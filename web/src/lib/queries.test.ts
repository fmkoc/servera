import { QueryClient } from '@tanstack/react-query'
import { expect, test } from 'vitest'
import { dbTablesQuery, githubReposQuery, keys, logsQuery, observabilityQuery } from './queries'
import type { SeriesResult } from './types'

test('invalidating the database refreshes its lists and details in one environment', async () => {
  const client = new QueryClient()
  const matching = [
    dbTablesQuery('service', 'production').queryKey,
    keys.dbRows('service', 'production', 'public.items', 50, undefined, []),
    keys.dbRow('service', 'production', 'public.items', { id: '42' }),
    keys.dbDocuments('service', 'production', 'app.items', '', '', 20),
    keys.dbKeys('service', 'production', 'cache:*'),
    keys.dbKey('service', 'production', '2a'),
  ]
  const others = [
    keys.dbTables('service', 'staging'),
    keys.dbTables('another-service', 'production'),
    keys.deployments('service', 'production'),
  ]
  for (const key of [...matching, ...others]) client.setQueryData(key, true)

  await client.invalidateQueries({ queryKey: keys.database('service', 'production') })

  for (const key of matching) expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  for (const key of others) expect(client.getQueryState(key)?.isInvalidated).toBe(false)
})

test('invalidating project canvases refreshes every environment of that project', async () => {
  const client = new QueryClient()
  const production = keys.canvas('project', 'production')
  const staging = keys.canvas('project', 'staging')
  const other = keys.canvas('another-project', 'production')
  for (const key of [production, staging, other]) client.setQueryData(key, true)

  await client.invalidateQueries({ queryKey: keys.projectCanvases('project') })

  expect(client.getQueryState(production)?.isInvalidated).toBe(true)
  expect(client.getQueryState(staging)?.isInvalidated).toBe(true)
  expect(client.getQueryState(other)?.isInvalidated).toBe(false)
})

test('shared queries distinguish their request scope and filters', () => {
  const client = new QueryClient()
  const disk = observabilityQuery('project', 'production', 'disk', '1h', ['app']).queryKey
  const logs = logsQuery('project', 'production', { q: 'error', from: '1h', limit: 150 }).queryKey
  const repos = githubReposQuery('workspace').queryKey
  const diskResult: SeriesResult = { metric: 'disk', since: '1h', step: '1m', times: [], series: [], warnings: [] }
  const logPage = { entries: [], hasMore: false }
  client.setQueryData(disk, diskResult)
  client.setQueryData(logs, logPage)
  client.setQueryData(repos, [])

  expect(client.getQueryData(keys.observability('project', 'production', 'disk', '1h', ['app']))).toEqual(diskResult)
  expect(client.getQueryData(keys.observability('project', 'production', 'disk', '1h', ['another-app']))).toBeUndefined()
  expect(client.getQueryData(keys.observability('project', 'staging', 'disk', '1h', ['app']))).toBeUndefined()
  expect(client.getQueryData(keys.logs('project', 'production', { q: 'error', from: '1h', limit: 150 }))).toEqual(logPage)
  expect(client.getQueryData(keys.logs('project', 'production', { q: 'error', from: '1h', limit: 300 }))).toBeUndefined()
  expect(client.getQueryData(keys.logs('project', 'production', { q: 'error', from: '1h', limit: 150, services: ['app'] }))).toBeUndefined()
  expect(client.getQueryData(keys.githubRepos('workspace'))).toEqual([])
  expect(client.getQueryData(keys.githubRepos('another-workspace'))).toBeUndefined()
  expect(githubReposQuery(undefined).enabled).toBe(false)
})
