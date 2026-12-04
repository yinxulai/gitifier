import { describe, expect, it } from 'vitest'
import {
  commentAnchor,
  mapApiResourceToWebPath,
  mapGithubReason,
  parseRepoApiUrl,
  toHumanUrl
} from './github-url'

const repo = { html_url: 'https://github.com/yinxulai/gitifier', full_name: 'yinxulai/gitifier' }

describe('parseRepoApiUrl', () => {
  it('解析 repos/{owner}/{repo}/... 形状', () => {
    const parsed = parseRepoApiUrl('https://api.github.com/repos/yinxulai/gitifier/pulls/12')
    expect(parsed).not.toBeNull()
    expect(parsed?.owner).toBe('yinxulai')
    expect(parsed?.repo).toBe('gitifier')
    expect(parsed?.rest).toEqual(['pulls', '12'])
  })

  it('拒绝非 github api 域名', () => {
    expect(parseRepoApiUrl('https://gitlab.com/repos/a/b/issues/1')).toBeNull()
  })

  it('拒绝残缺 / 非法输入', () => {
    expect(parseRepoApiUrl(null)).toBeNull()
    expect(parseRepoApiUrl('not a url')).toBeNull()
    expect(parseRepoApiUrl('https://api.github.com/repos/only-owner')).toBeNull()
  })
})

describe('toHumanUrl', () => {
  it('issues 的 API 地址转成网页 issues 地址', () => {
    expect(
      toHumanUrl({ url: 'https://api.github.com/repos/yinxulai/gitifier/issues/7' }, repo)
    ).toBe('https://github.com/yinxulai/gitifier/issues/7')
  })

  it('pulls 的 API 地址转成 /pull/{n}（单数）', () => {
    expect(
      toHumanUrl({ url: 'https://api.github.com/repos/yinxulai/gitifier/pulls/123' }, repo)
    ).toBe('https://github.com/yinxulai/gitifier/pull/123')
  })

  it('discussion 同样可转', () => {
    expect(
      toHumanUrl({ url: 'https://api.github.com/repos/yinxulai/gitifier/discussions/4' }, repo)
    ).toBe('https://github.com/yinxulai/gitifier/discussions/4')
  })

  it('commit 转成 /commit/{sha}', () => {
    expect(
      toHumanUrl(
        { url: 'https://api.github.com/repos/yinxulai/gitifier/commits/abc1234' },
        repo
      )
    ).toBe('https://github.com/yinxulai/gitifier/commit/abc1234')
  })

  it('releases 拿不到 tag 时退回仓库首页', () => {
    expect(
      toHumanUrl({ url: 'https://api.github.com/repos/yinxulai/gitifier/releases/998877' }, repo)
    ).toBe(repo.html_url)
  })

  it('无法识别的资源也退回仓库首页，而不是暴露 API 地址', () => {
    expect(
      toHumanUrl({ url: 'https://api.github.com/repos/yinxulai/gitifier/check-suites/5' }, repo)
    ).toBe(repo.html_url)
  })

  it('Issue 评论带 #issuecomment- 锚点', () => {
    expect(
      toHumanUrl(
        {
          url: 'https://api.github.com/repos/yinxulai/gitifier/issues/7',
          latest_comment_url: 'https://api.github.com/repos/yinxulai/gitifier/issues/comments/42'
        },
        repo
      )
    ).toBe('https://github.com/yinxulai/gitifier/issues/7#issuecomment-42')
  })

  it('PR 行内评论带 #discussion_r 锚点', () => {
    expect(
      toHumanUrl(
        {
          url: 'https://api.github.com/repos/yinxulai/gitifier/pulls/9',
          latest_comment_url: 'https://api.github.com/repos/yinxulai/gitifier/pulls/comments/77'
        },
        repo
      )
    ).toBe('https://github.com/yinxulai/gitifier/pull/9#discussion_r77')
  })

  it('没有 html_url 时用 full_name 拼', () => {
    expect(toHumanUrl({ url: 'https://api.github.com/repos/a/b/releases/1' }, { full_name: 'a/b' })).toBe(
      'https://github.com/a/b'
    )
  })

  it('完全没有 ctx 时退回 subject.url', () => {
    expect(toHumanUrl({ url: 'https://api.github.com/notifications/threads/1' }, null)).toBe(
      'https://api.github.com/notifications/threads/1'
    )
  })

  it('什么都没有时返回空串', () => {
    expect(toHumanUrl(null, null)).toBe('')
  })

  it('latest_comment_url 里不认识的评论类型不加锚点', () => {
    expect(commentAnchor('https://api.github.com/repos/a/b/releases/comments/1')).toBeNull()
  })
})

describe('mapApiResourceToWebPath', () => {
  it('actions/runs 可映射', () => {
    expect(mapApiResourceToWebPath('https://github.com/a/b', ['actions', 'runs', '321'])).toBe(
      'https://github.com/a/b/actions/runs/321'
    )
  })

  it('缺少 id 段时返回 null', () => {
    expect(mapApiResourceToWebPath('https://github.com/a/b', ['issues'])).toBeNull()
  })
})

describe('mapGithubReason', () => {
  it('已知 reason 原样保留', () => {
    expect(mapGithubReason('review_requested')).toBe('review_requested')
    expect(mapGithubReason('ci_activity')).toBe('ci_activity')
  })

  it('未知 / 空 reason 归到 other', () => {
    expect(mapGithubReason('security_alert')).toBe('other')
    expect(mapGithubReason(null)).toBe('other')
  })
})
