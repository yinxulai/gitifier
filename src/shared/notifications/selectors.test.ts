import { describe, expect, it } from 'vitest'
import {
  compareNotifications,
  countUnread,
  filterByProviders,
  groupByReadState,
  reasonLabel,
  sortNotifications
} from './selectors'
import type { UnifiedNotification } from '../providers/types'

function make(
  id: string,
  overrides: Partial<UnifiedNotification> = {}
): UnifiedNotification {
  return {
    id,
    providerId: 'github',
    title: `title-${id}`,
    subtitle: 'yinxulai/gitifier',
    reason: 'mention',
    url: 'https://github.com/yinxulai/gitifier/issues/1',
    unread: true,
    updatedAt: '2026-12-04T10:00:00Z',
    ...overrides
  }
}

describe('sortNotifications', () => {
  it('未读优先，同状态按 updatedAt 倒序', () => {
    const list = [
      make('read-new', { unread: false, updatedAt: '2026-12-04T12:00:00Z' }),
      make('unread-old', { unread: true, updatedAt: '2026-12-04T08:00:00Z' }),
      make('unread-new', { unread: true, updatedAt: '2026-12-04T11:00:00Z' }),
      make('read-old', { unread: false, updatedAt: '2026-12-04T07:00:00Z' })
    ]

    expect(sortNotifications(list).map((item) => item.id)).toEqual([
      'unread-new',
      'unread-old',
      'read-new',
      'read-old'
    ])
  })

  it('不修改入参数组', () => {
    const list = [make('a', { unread: false }), make('b', { unread: true })]
    const snapshot = list.map((item) => item.id)
    sortNotifications(list)
    expect(list.map((item) => item.id)).toEqual(snapshot)
  })

  it('updatedAt 非法时排到最后，不抛错', () => {
    const list = [
      make('broken', { updatedAt: 'not-a-date' }),
      make('valid', { updatedAt: '2026-12-04T10:00:00Z' })
    ]
    expect(sortNotifications(list).map((item) => item.id)).toEqual(['valid', 'broken'])
  })

  it('compareNotifications 对未读返回负数', () => {
    expect(compareNotifications(make('a', { unread: true }), make('b', { unread: false }))).toBeLessThan(0)
  })
})

describe('countUnread', () => {
  it('只数未读', () => {
    expect(countUnread([make('a'), make('b', { unread: false }), make('c')])).toBe(2)
  })

  it('空列表为 0', () => {
    expect(countUnread([])).toBe(0)
  })
})

describe('filterByProviders', () => {
  it('按 provider 过滤', () => {
    const list = [make('a'), make('b', { providerId: 'gitlab' })]
    expect(filterByProviders(list, ['github']).map((item) => item.id)).toEqual(['a'])
    expect(filterByProviders(list, ['gitlab']).map((item) => item.id)).toEqual(['b'])
  })

  it('空过滤条件返回全部', () => {
    expect(filterByProviders([make('a'), make('b')], [])).toHaveLength(2)
  })
})

describe('groupByReadState', () => {
  it('分成未读/已读两组且组内有序', () => {
    const groups = groupByReadState([
      make('r1', { unread: false, updatedAt: '2026-12-04T09:00:00Z' }),
      make('u1', { unread: true, updatedAt: '2026-12-04T08:00:00Z' }),
      make('u2', { unread: true, updatedAt: '2026-12-04T11:00:00Z' })
    ])

    expect(groups.map((group) => group.key)).toEqual(['unread', 'read'])
    expect(groups[0]?.items.map((item) => item.id)).toEqual(['u2', 'u1'])
    expect(groups[1]?.items.map((item) => item.id)).toEqual(['r1'])
  })

  it('全部已读时不返回未读组', () => {
    const groups = groupByReadState([make('a', { unread: false })])
    expect(groups.map((group) => group.key)).toEqual(['read'])
  })

  it('空列表返回空数组', () => {
    expect(groupByReadState([])).toEqual([])
  })
})

describe('reasonLabel', () => {
  it('映射成中文标签', () => {
    expect(reasonLabel('review_requested')).toBe('待你评审')
    expect(reasonLabel('ci_activity')).toBe('CI 失败')
    expect(reasonLabel('other')).toBe('其他')
  })
})
