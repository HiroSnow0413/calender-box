import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FlatCompat } from '@eslint/eslintrc'

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) })

export default [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  // mcp-server は別パッケージなので、ルートの lint 対象から外す
  { ignores: ['.next/**', 'node_modules/**', 'mcp-server/**'] },
]
