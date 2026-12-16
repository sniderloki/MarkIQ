import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const read = rel => readFileSync(resolve(ROOT, rel), 'utf8')

test('main.jsx enables React Router v7 future flags', () => {
  const main = read('src/main.jsx')
  assert.match(main, /v7_startTransition:\s*true/)
  assert.match(main, /v7_relativeSplatPath:\s*true/)
})

test('Field.jsx sets name attribute fallback from id', () => {
  const field = read('src/components/auth/Field.jsx')
  assert.match(field, /name=\{props\.name \|\| props\.id\}/)
})

test('interactive text/checkbox/number/file inputs include id and name attributes', () => {
  const files = [
    'src/pages/auth/Login.jsx',
    'src/pages/auth/Register.jsx',
    'src/components/layout/Topbar.jsx',
    'src/pages/BusinessProfile.jsx',
    'src/pages/KnowledgeBase.jsx',
  ]
  for (const file of files) {
    const src = read(file)
    const inputs = [...src.matchAll(/<input\b[\s\S]*?>/g)].map(m => m[0])
    assert.ok(inputs.length > 0, `expected <input> tags in ${file}`)
    for (const tag of inputs) {
      assert.match(tag, /\bid=/, `${file} input missing id: ${tag}`)
      assert.match(tag, /\bname=/, `${file} input missing name: ${tag}`)
    }
  }
})

test('Sidebar and Settings share workspace settings state without window event hacks or window.prompt', () => {
  const sidebar = read('src/components/layout/Sidebar.jsx')
  const settings = read('src/pages/Settings.jsx')
  assert.doesNotMatch(sidebar, /useApi\(['"]\/api\/settings['"]\)/)
  assert.doesNotMatch(settings, /useApi\(['"]\/api\/settings['"]\)/)
  assert.doesNotMatch(sidebar, /markiq:settings-updated/)
  assert.doesNotMatch(settings, /markiq:settings-updated/)
  assert.doesNotMatch(sidebar, /window\.prompt/)
})

test('Settings.jsx exposes workspace member management wired to /api/workspaces/members', () => {
  const settings = read('src/pages/Settings.jsx')
  assert.match(settings, /\/api\/workspaces\/members/)
  assert.match(settings, /method:\s*['"]PATCH['"]/)
  assert.match(settings, /method:\s*['"]DELETE['"]/)
  assert.match(settings, /CustomSelect/)
  assert.match(settings, /Workspace members/)
})
