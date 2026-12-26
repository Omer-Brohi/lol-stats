// Reads the site's own source files and fails if any of them links to another website.
// No sportsbook links, affiliate codes or ads: the footer's three credits are the only exception.
// It lives in scripts/ because it reads files from disk, which code in src/ (made for the browser) can't do.
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CREDIT_LINKS } from '../src/lib/footer.ts'

// Written out again on purpose: adding a link to CREDIT_LINKS alone must not be enough to get it onto the site
const ALLOWED = ['https://oracleselixir.com/', 'https://lol.fandom.com/', 'https://creativecommons.org/licenses/by-sa/3.0/']
const CREDITS_FILE = 'src/lib/footer.ts'
const SVG_NAMESPACE = 'http://www.w3.org/2000/svg' // the name of the SVG format, required in .svg files. Not a link

const SITE = join(import.meta.dirname, '..')

/** Every web address in a text: http(s)://..., "//example.com/..." in quotes, and www.... */
function findAddresses(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s'"`<>)]*|(?<=['"`(])\/\/[^\s'"`<>)]+|(?<!\/)\bwww\.[^\s'"`<>)]+/gi) ?? []
  return found.filter((address) => address !== SVG_NAMESPACE)
}

/** Every way of opening a page that doesn't go through the router, e.g. href={something}. */
function findLinkCode(text: string): string[] {
  return text.match(/\bhref\s*[=:]\s*(\{[^}]*\}|\S+)|window\.open|location\.(assign|replace|href)/g) ?? []
}

/** The files that end up on the site: src/, public/ and index.html. Not public/data/: the site only shows it as text. */
function siteFiles(): { name: string; text: string }[] {
  const inFolder = (folder: string) =>
    readdirSync(join(SITE, folder), { withFileTypes: true }).flatMap((entry): string[] => {
      const path = `${folder}/${entry.name}`
      if (path === 'public/data') return []
      return entry.isDirectory() ? inFolder(path) : [path]
    })
  return ['index.html', ...inFolder('src'), ...inFolder('public')]
    .map((name) => ({ name: relative(SITE, join(SITE, name)), text: readFileSync(join(SITE, name), 'utf8') }))
}

describe('no outside links', () => {
  const files = siteFiles()

  it('looks at the whole site', () => {
    const names = files.map((f) => f.name)
    for (const name of ['index.html', 'src/App.tsx', 'src/components/LineChecker.tsx', CREDITS_FILE]) expect(names).toContain(name)
  })

  it('allows exactly the three credit links', () => {
    expect(Object.values(CREDIT_LINKS)).toEqual(ALLOWED)
  })

  it('has no other web address in any file', () => {
    const outside = files.flatMap(({ name, text }) =>
      findAddresses(text).filter((address) => !(name === CREDITS_FILE && ALLOWED.includes(address))).map((address) => `${name}: ${address}`))
    expect(outside).toEqual([])
  })

  it('has no link whose address is worked out in code, except the credits', () => {
    const outside = files.filter(({ name }) => /\.tsx?$/.test(name)).flatMap(({ name, text }) =>
      findLinkCode(text).filter((code) => !/^href=\{CREDIT_LINKS\.\w+\}$/.test(code)).map((code) => `${name}: ${code}`))
    expect(outside).toEqual([])
  })
})

describe('the link finder itself', () => {
  it('finds the kinds of link we never want', () => {
    expect(findAddresses('<a href="https://sportsbook.example/?ref=123">Bet</a>')).toEqual(['https://sportsbook.example/?ref=123'])
    expect(findAddresses('<script src="//ads.example/show.js"></script>')).toEqual(['//ads.example/show.js'])
    expect(findAddresses("go('www.sportsbook.example')")).toEqual(['www.sportsbook.example'])
    expect(findLinkCode('<a href={game.url}>')).toEqual(['href={game.url}'])
    expect(findLinkCode('window.open(address)')).toEqual(['window.open'])
  })

  it('leaves comments and SVG files alone', () => {
    expect(findAddresses('const a = 1 // see chart.ts')).toEqual([])
    expect(findAddresses(`<svg xmlns="${SVG_NAMESPACE}">`)).toEqual([])
  })
})
