import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import {numn, PEOPLE} from '../../../../../mock/fixtures.js'
import {anon, castVotes, CHAIN, delegation, delegationData, split, splitAbstain, standard, voteData} from '../../../../../mock/fixtures/governance.js'
import {ss58Encode} from '@/lib/ss58'
import {all, cardsFit, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ReferendumPage from './page'
import {Referendum, Play, curated, story, curatedCase, cast, withPlay, deciding, single, singleVote, everyAction, convictionVotes, manyVotes, many, anons, delegators, delegatedVotes, delegatedRef, fewAndMany} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Votes', ...pageMeta(ReferendumPage)}

// the votes tab opened on the list and page the query names
const castAt = (r: Referendum, votes: object[], query: Record<string, string>) => cast(r, votes, 'votes', {}, [], query)

const expandRow = (label: string): Play => async ({canvas, userEvent}) => {
    const row = (await canvas.findAllByText(label)).map(el => el.closest('tr')).find(tr => tr != null)!
    await userEvent.click(within(row).getByRole('button', {name: 'expand'}))
}

const expandAll: Play = async ({canvas, userEvent}) => {
    for (const button of await canvas.findAllByRole('button', {name: 'expand'})) await userEvent.click(button)
}

type Canvas = Parameters<NonNullable<Play>>[0]['canvas']

// the account cells of the list on screen, one per row
const accounts = async (canvas: Canvas) => {
    const rows = (await canvas.findAllByRole('row')).slice(1)
    return rows.map(row => row.querySelector('td')!.textContent)
}

const chipLinks = (canvas: Canvas) =>
    canvas.getAllByRole('link').filter(link => link.getAttribute('href')?.includes('group=') && !link.closest('[data-slot=card], [data-slot=pagination]'))

const chips = (canvas: Canvas) => chipLinks(canvas).map(link => `${link.textContent}|${link.getAttribute('href')}`)

// each row names the block of its latest vote
const castWhen: Play = async ({canvas}) => {
    const row = (await canvas.findAllByRole('row'))[1]
    await expect(within(row).getByRole('link', {name: /^#[\d,]+$/})).toBeVisible()
    await expect(within(row.closest('table')!).getByRole('columnheader', {name: 'Block'})).toBeVisible()
}

export const Empty = withPlay(curatedCase(7, 'votes'), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['No aye votes.'])
    await expect(chipLinks(canvas).map(link => link.textContent)).toEqual(['Aye0', 'Nay0', 'Abstain0'])
})

export const One = withPlay(cast(single, singleVote, 'votes'), async context => {
    await expect(await accounts(context.canvas)).toEqual(['Polaris GuildPivotal'])
    await castWhen!(context)
})

export const NayEmpty = withPlay(castAt(single, singleVote, {group: 'nay'}), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['No nay votes.'])
})

export const AbstainEmpty = withPlay(castAt(single, singleVote, {group: 'abstain'}), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['No abstain votes.'])
})

// a referendum without split votes has no split list, asking for it opens the first list holding votes
export const SplitAbsent = withPlay(castAt(single, singleVote, {group: 'split'}), async ({canvas}) => {
    const groupChips = chipLinks(canvas)
    await expect(groupChips.map(link => link.textContent)).toEqual(['Aye1', 'Nay0', 'Abstain0'])
    await expect(groupChips[0].dataset.variant).toBe('solid')
    await expect(await accounts(canvas)).toEqual(['Polaris GuildPivotal'])
})

export const EveryKind = withPlay(
    story(everyAction.referendum, 'votes', everyAction.data),
    all(cardsFit, async context => {
        await expect(chipLinks(context.canvas).map(link => link.textContent)).toEqual(['Aye1', 'Nay1', 'Abstain1', 'Split1'])
        await expect(await accounts(context.canvas)).toHaveLength(1)
        await castWhen!(context)
    })
)

// the every kind referendum holds one vote in each list
export const NayOne = withPlay(
    story(everyAction.referendum, 'votes', everyAction.data, [], {group: 'nay'}),
    all(cardsFit, async context => {
        await expect(await accounts(context.canvas)).toHaveLength(1)
        await castWhen!(context)
    })
)

export const SplitOne = withPlay(
    story(everyAction.referendum, 'votes', everyAction.data, [], {group: 'split'}),
    all(cardsFit, async context => {
        await expect(await accounts(context.canvas)).toHaveLength(1)
        await castWhen!(context)
    })
)

export const AbstainOne = withPlay(
    story(everyAction.referendum, 'votes', everyAction.data, [], {group: 'abstain'}),
    all(cardsFit, async context => {
        await expect(await accounts(context.canvas)).toHaveLength(1)
        await castWhen!(context)
    })
)

export const EveryConviction = withPlay(cast(deciding(20, 'Votes at every conviction from 0x to 6x'), convictionVotes, 'votes'), all(cardsFit, async context => {
    await expandAll!(context)
    const panel = tabPanel(context.canvasElement, 'Referendum')
    const levels = [...panel.querySelectorAll('span')].filter(s => s.textContent === 'Conviction').map(s => s.nextElementSibling!.textContent)
    await expect(levels).toEqual(['0.1x', '1x', '2x', '3x', '4x', '5x', '6x'])
}))

const listSize = (kind: string, aye: boolean | null = null) => manyVotes.filter(v => v.kind === kind && (aye === null || v.aye === aye)).length

const pagedMany = (group: string, total: number, page = '1', isLast = false) =>
    withPlay(
        castAt(many, manyVotes, {group, page}),
        all(cardsFit, async ({canvas, canvasElement}) => {
            const expected = Math.min(20, total - (Number(page) - 1) * 20)
            await expect(await accounts(canvas)).toHaveLength(expected)
            const panel = tabPanel(canvasElement, 'Referendum')
            expectPagersFit(panel)
            const pager = within(within(panel).getByRole('navigation', {name: 'pagination'}))
            await expect(pager.getByRole('link', {current: 'page'})).toHaveTextContent(new RegExp(`^${page}$`))
            if (isLast) await expect(pager.getByRole('link', {name: 'next page'})).toHaveAttribute('aria-disabled', 'true')
        })
    )

const ayeCount = listSize('Standard', true)
const nayCount = listSize('Standard', false)
const splitCount = listSize('Split')
const abstainCount = listSize('SplitAbstain')

export const Many = pagedMany('aye', ayeCount, '1')

export const AyePage2 = pagedMany('aye', ayeCount, '2')

export const AyeLastPage = pagedMany('aye', ayeCount, lastPage(ayeCount), true)

export const NayMany = pagedMany('nay', nayCount, '1')

export const NayPage2 = pagedMany('nay', nayCount, '2')

export const NayLastPage = pagedMany('nay', nayCount, lastPage(nayCount), true)

export const SplitMany = pagedMany('split', splitCount, '1')

export const SplitPage2 = pagedMany('split', splitCount, '2')

export const SplitLastPage = pagedMany('split', splitCount, lastPage(splitCount), true)

export const AbstainMany = pagedMany('abstain', abstainCount, '1')

export const AbstainPage2 = pagedMany('abstain', abstainCount, '2')

export const AbstainLastPage = pagedMany('abstain', abstainCount, lastPage(abstainCount), true)

const MAX_U128 = '340282366920938463463374607431768211455'
export const ExtremeAmounts = withPlay(
    cast(
        deciding(40, 'Extreme u128 vote and delegated amounts'),
        [{...standard(PEOPLE[7], true, 'Locked6x', MAX_U128), block: 962_000}],
        'votes',
        {},
        [delegation(PEOPLE[0], PEOPLE[7], 'Locked6x', MAX_U128, '32')]
    ),
    all(cardsFit, async context => {
        await expandRow('Longest display a chain can hold')!(context)
        await cardsFit(context)
    })
)

export const EmptyPastLastPage = withPlay(castAt(single, singleVote, {group: 'aye', page: '99'}), async ({canvas, canvasElement}) => {
    await expect(await accounts(canvas)).toEqual(['No aye votes.'])
    const panel = tabPanel(canvasElement, 'Referendum')
    await expect(within(panel).queryByRole('link', {current: 'page'})).toBeNull()
    expectPagersFit(panel)
})

const withDelegators = (list: object[]) => cast(delegatedRef, delegatedVotes, 'votes', {}, list)

// fixtures hold 52.5M active issuance. Once the decision period is over,
// support needs about 1% on big_spender, 0.75% on medium_spender and 0.5% on
// small_spender. Approval needs half the votes cast
const row = async (canvas: Canvas, name: string) => (await canvas.findAllByText(name)).map(el => el.closest('tr')).find(tr => tr != null)!

const inlineLimitVotes = [PEOPLE[5], PEOPLE[3], PEOPLE[1], PEOPLE[6], PEOPLE[0]].map((voter, i) => ({
    ...standard(voter, true, 'Locked2x', numn(900_000 - i * 100_000)),
    block: 962_000 + i * 1_000,
}))
const inlineLimitDelegators = [
    ...delegators(PEOPLE[3], anons(60, 3)),
    ...delegators(PEOPLE[1], anons(70, 10)),
    ...delegators(PEOPLE[6], anons(90, 11)),
    ...delegators(PEOPLE[0], anons(110, 13)),
]

// covers the full INLINE_DELEGATORS = 10 boundary: 0, 3, exact 10 (no link), 11 (singular), and 13 (plural)
export const DelegatorsInlineLimits = withPlay(cast(delegatedRef, inlineLimitVotes, 'votes', {}, inlineLimitDelegators), async context => {
    await expandAll!(context)
    const checks: [string, string, number, string | null][] = [
        ['Nova Fund', '0', 0, null],
        ['Redshift', '3', 3, null],
        ['Orbit Labs', '10', 10, null],
        ['Muddy Waters', '11', 10, '1 more delegator on the account page'],
        ['Polaris Guild', '13', 10, '3 more delegators on the account page'],
    ]
    for (const [name, total, inlineCount, moreLink] of checks) {
        const detail = (await row(context.canvas, name)).nextElementSibling as HTMLElement
        const received = within(detail).getByRole('heading', {name: 'Received votes'}).parentElement!
        await expect(within(received).getByText('Delegators').nextElementSibling).toHaveTextContent(new RegExp(`^${total}$`))
        if (inlineCount === 0) {
            await expect(within(detail).queryByRole('heading', {name: 'Delegation list'})).toBeNull()
        } else {
            await expect(within(detail).getAllByRole('row').slice(1)).toHaveLength(inlineCount)
        }
        if (moreLink == null) {
            await expect(within(detail).queryByRole('link', {name: /more delegator/})).toBeNull()
        } else {
            await expect(within(detail).getByRole('link', {name: moreLink})).toBeVisible()
        }
    }
})

// five thousand delegations behind one vote, every one counted and ten listed
export const DelegatorsThousands = withPlay(withDelegators(delegators(PEOPLE[0], anons(1000, 5000), 1_000)), async context => {
    await expandRow('Polaris Guild')!(context)
    await expect(await context.canvas.findByRole('link', {name: '4,990 more delegators on the account page'})).toBeVisible()
    const stat = within(context.canvas.getByRole('heading', {name: 'Received votes'}).parentElement!)
    await expect(stat.getByText('Delegators').nextElementSibling).toHaveTextContent('5,000')
})

// two delegations of 0.3 and 0.15 behind one standing vote
export const DelegatorsAddUp = withPlay(withDelegators([delegation(anon(80), PEOPLE[3], 'Locked1x', numn(0.3), '31'), delegation(anon(81), PEOPLE[3], 'Locked1x', numn(0.15), '31')]), async ({canvas}) => {
    const r = await row(canvas, 'Redshift')
    await expect(within(r).getByText('0.45 NUMN')).toBeInTheDocument()
})

// the delegation made once the referendum had ended is not one it counted, so
// the vote list leaves it out though the target holds it today
const endedRef = {...curated(0), id: '26', index: 26, title: 'A delegation made after the end stays off the vote list'}
const countedDelegation = delegation(anon(90), PEOPLE[0], 'Locked1x', numn(5_000), '31')
const laterDelegation = delegation(anon(91), PEOPLE[0], 'Locked3x', numn(70_000), '31')
export const DelegatedAfterEnd = withPlay(
    cast(endedRef, [{...standard(PEOPLE[0], true, 'Locked2x', numn(400_000)), block: 962_000}], 'votes', delegationData([countedDelegation, laterDelegation]), [countedDelegation]),
    async context => {
        await expandRow('Polaris Guild')!(context)
        const listed = (who: {id: string}) => context.canvas.queryAllByRole('link').some(link => link.getAttribute('href') === `/account/${ss58Encode(who.id, CHAIN.ss58)}`)
        await waitFor(() => expect(listed(countedDelegation.who)).toBe(true))
        await expect(listed(laterDelegation.who)).toBe(false)
        const stat = within(context.canvas.getByRole('heading', {name: 'Received votes'}).parentElement!)
        await expect(stat.getByText('Delegators').nextElementSibling).toHaveTextContent('1')
    }
)

// two votes of 1,000 at 1x, the second carrying a 2,000 delegation at 1x,
// take a quarter and three quarters of the aye tally
export const ShareCountsDelegations = withPlay(
    cast(
        {...delegatedRef, title: 'Each vote takes its share of the aye tally'},
        [
            {...standard(PEOPLE[5], true, 'Locked1x', numn(1_000)), block: 962_000},
            {...standard(PEOPLE[3], true, 'Locked1x', numn(1_000)), block: 963_000},
        ],
        'votes',
        {},
        [delegation(anon(80), PEOPLE[3], 'Locked1x', numn(2_000), '31')]
    ),
    async ({canvas}) => {
        const share = async (name: string) => within(await row(canvas, name)).getByText(/%$/).textContent
        await expect(await share('Nova Fund')).toBe('25.00%')
        await expect(await share('Redshift')).toBe('75.00%')
    }
)

const nayVote = {...standard(PEOPLE[4], false, 'Locked1x', numn(5_000)), block: 965_000}
const searchVotes = [...delegatedVotes, nayVote]
const voterIs = (who: {id: string}) => (v: {voter: {id: string}}) => v.voter.id === who.id

// the server's answer to a search. keep picks the votes it finds, given the
// targets of the delegators it names
type Carried = (v: {voter: {id: string}}, carriers: string[]) => boolean
const searchAt = (query: Record<string, string>, keep: Carried, named: object[] = [], delegated: object[] = fewAndMany) => {
    const {referendum, ...all} = castVotes(delegatedRef, searchVotes, delegated)
    type Where = {AND?: {OR: [object, {voter: {id_in: string[]}}]}[]; delegator?: object}
    const hits = (where: Where) => voteData(referendum.index, searchVotes.filter(v => keep(v, where.AND![0].OR[1].voter.id_in)))
    return story(
        referendum,
        'votes',
        {
            ...all,
            votes: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votes(args),
            votesConnection: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votesConnection(args),
            delegatedVotes: (args: {where: Where; limit: number; offset?: number}) => (args.where.delegator ? named : all.delegatedVotes(args)),
        },
        [],
        query
    )
}

// a name finds the vote it belongs to, every list counts what it finds and
// the list links keep the search
export const SearchVoter = withPlay(searchAt({q: 'Redshift'}, voterIs(PEOPLE[3])), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['Redshift'])
    await expect(canvas.getByPlaceholderText('Search for address/identity')).toHaveValue('Redshift')
    await expect(chips(canvas).filter(c => c.startsWith('Aye') || c.startsWith('Nay') || c.startsWith('Abstain'))).toEqual(
        ['Aye1', 'Nay0', 'Abstain0'].map((c, i) => `${c}|/referendum/22?tab=votes&group=${['aye', 'nay', 'abstain'][i]}&q=Redshift`)
    )
})

// a delegator's address finds the vote carrying its delegation
const delegatorOfRedshift = fewAndMany[0] as {who: {id: string}}
export const SearchDelegator = withPlay(
    searchAt({q: ss58Encode(delegatorOfRedshift.who.id, CHAIN.ss58)}, (v, carriers) => carriers.includes(v.voter.id), [{voter: {id: PEOPLE[3].id}, delegator: {id: delegatorOfRedshift.who.id}}]),
    async ({canvas}) => {
        await expect(await accounts(canvas)).toEqual(['Redshift'])
    }
)

// a delegator's identity name queries delegatedVotes with nameMatch and surfaces the carrying vote
export const SearchDelegatorByName: StoryObj = (() => {
    const {referendum, ...all} = castVotes(delegatedRef, searchVotes, fewAndMany)
    type DelegatorWhere = {OR?: {identityDisplay_containsInsensitive?: string}[]}
    type Where = {AND?: {OR: [object, {voter: {id_in: string[]}}]}[]; delegator?: DelegatorWhere}
    const hits = (where: Where) => voteData(referendum.index, searchVotes.filter(v => where.AND![0].OR[1].voter.id_in.includes(v.voter.id)))
    const matchedDelegator = (d: DelegatorWhere) =>
        d.OR?.[0]?.identityDisplay_containsInsensitive?.toLowerCase() === 'longest display' ? [{voter: {id: PEOPLE[0].id}, delegator: {id: PEOPLE[7].id}}] : []
    return withPlay(
        story(
            referendum,
            'votes',
            {
                ...all,
                votes: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votes(args),
                votesConnection: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votesConnection(args),
                delegatedVotes: (args: {where: Where; limit: number; offset?: number}) => (args.where.delegator ? matchedDelegator(args.where.delegator) : all.delegatedVotes(args)),
            },
            [],
            {q: 'Longest display'}
        ),
        async context => {
            await expect(await accounts(context.canvas)).toEqual(['Polaris Guild'])
            await expandRow('Polaris Guild')!(context)
            await expect(await context.canvas.findByText(PEOPLE[7].identityDisplay!)).toBeVisible()
        }
    )
})()

// a searched delegator past the inline ten still shows in the panel
const polarisDelegators = delegators(PEOPLE[0], anons(80, 13)).sort((a, b) => Number(BigInt(b.balance) - BigInt(a.balance)))
const smallestOfPolaris = polarisDelegators.at(-1)!.who
export const SearchDelegatorOverInlineLimit = withPlay(
    searchAt({q: ss58Encode(smallestOfPolaris.id, CHAIN.ss58)}, (v, carriers) => carriers.includes(v.voter.id), [{voter: {id: PEOPLE[0].id}, delegator: {id: smallestOfPolaris.id}}], polarisDelegators),
    async context => {
        await expandRow('Polaris Guild')!(context)
        const href = `/account/${ss58Encode(smallestOfPolaris.id, CHAIN.ss58)}`
        await waitFor(() => expect(context.canvas.queryAllByRole('link').some(link => link.getAttribute('href') === href)).toBe(true))
        await expect(await context.canvas.findByRole('link', {name: '2 more delegators on the account page'})).toBeVisible()
    }
)

// a search that only finds nay opens the nay list
export const SearchOpensListWithHits = withPlay(searchAt({q: 'Spamlord'}, voterIs(PEOPLE[4])), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['Spamlord'])
    await expect(chips(canvas).find(c => c.startsWith('Nay'))).toMatch(/^Nay1\|/)
})

// the list a link asks for stays open though the search finds nothing in it
export const SearchKeepsListAsked = withPlay(searchAt({q: 'Spamlord', group: 'aye'}, voterIs(PEOPLE[4])), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['No matching aye votes.'])
})

export const SearchNoMatch = withPlay(searchAt({q: 'nobody by this name'}, () => false), async ({canvas}) => {
    await expect(await accounts(canvas)).toEqual(['No matching aye votes.'])
})

// verifies accountSearch decodes address / H256 hex into voter.id_eq rather than falling back to name search
const searchVoterById = (q: string): StoryObj => {
    const {referendum, ...all} = castVotes(delegatedRef, searchVotes, fewAndMany)
    type Where = {AND?: {OR: [{voter?: {id_eq?: string}}, {voter: {id_in: string[]}}]}[]; delegator?: {id_eq?: string}}
    const hits = (where: Where) => {
        const id = where.AND?.[0].OR[0].voter?.id_eq
        return voteData(referendum.index, id ? searchVotes.filter(v => v.voter.id === id) : [])
    }
    return withPlay(
        story(
            referendum,
            'votes',
            {
                ...all,
                votes: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votes(args),
                votesConnection: (args: {where: Where}) => (args.where.AND ? hits(args.where) : all).votesConnection(args),
                delegatedVotes: (args: {where: Where; limit: number; offset?: number}) => (args.where.delegator ? [] : all.delegatedVotes(args)),
            },
            [],
            {q}
        ),
        async ({canvas}) => {
            await expect(await accounts(canvas)).toEqual(['Redshift'])
        }
    )
}

export const SearchVoterForeignSs58 = searchVoterById(ss58Encode(PEOPLE[3].id, 0))

export const SearchVoterH256 = searchVoterById(`0x${PEOPLE[3].id.slice(2).toUpperCase()}`)

const pivotalTip =
    (name: string, tip: string): Play =>
    async ({canvas, userEvent}) => {
        await userEvent.hover(within(await row(canvas, name)).getByText('Pivotal'))
        await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent(tip)
    }

const noPivotal: Play = async ({canvas}) => {
    await canvas.findAllByRole('row')
    await expect(canvas.queryByText('Pivotal')).toBeNull()
}

// the only vote carries both curves, without it nothing is cast
export const PivotalVoter = withPlay(cast(single, singleVote, 'votes'), pivotalTip('Polaris Guild', 'Stops passing without this vote'))

// a 500K delegation lifts support from 100K to 600K, past the 525K curve.
// The delegator and the vote carrying it each decide it
const liftedRef = deciding(32, 'A delegation lifts support past its curve')
export const PivotalDelegator = withPlay(
    cast(liftedRef, [{...standard(PEOPLE[3], true, 'Locked1x', numn(100_000)), block: 962_000}], 'votes', {}, [delegation(anon(80), PEOPLE[3], 'Locked1x', numn(500_000), '31')]),
    async context => {
        await expect(within(await row(context.canvas, 'Redshift')).getByText('Pivotal')).toBeVisible()
        await expandRow('Redshift')!(context)
        const delegator = context.canvas.getByRole('heading', {name: 'Delegation list'}).parentElement!
        await context.userEvent.hover(within(delegator).getByText('Pivotal'))
        await expect(await within(document.body).findByRole('tooltip')).toHaveTextContent('Stops passing without this delegation')
    }
)

// a split's 1M aye part is the only support the tally holds
export const PivotalSplit = withPlay(
    cast(deciding(33, 'A split vote holds all the support'), [{...split(PEOPLE[1], numn(1_000_000), numn(0)), block: 962_000}], 'votes', {}, [], {group: 'split'}),
    pivotalTip('Orbit Labs', 'Stops passing without this vote')
)

// a split abstain contributes capital to support alone, lifting support past the 525K floor
export const PivotalAbstain = withPlay(
    cast(
        deciding(39, 'An abstain vote supplies the support the tally needs'),
        [
            {...standard(PEOPLE[0], true, 'Locked1x', numn(100_000)), block: 962_000},
            {...splitAbstain(PEOPLE[3], '0', '0', numn(500_000)), block: 963_000},
        ],
        'votes',
        {},
        [],
        {group: 'abstain'}
    ),
    pivotalTip('Redshift', 'Stops passing without this vote')
)

// ongoing before decidingSince is not live yet, so votes cast during prepare stay unmarked
export const PivotalWhilePreparing = withPlay(curatedCase(9, 'votes'), noPivotal)

// two votes of 600K each, either one alone still clears the 525K support curve
export const PivotalNone = withPlay(
    cast(
        deciding(34, 'Either vote alone still passes'),
        [
            {...standard(PEOPLE[0], true, 'Locked1x', numn(600_000)), block: 962_000},
            {...standard(PEOPLE[5], true, 'Locked1x', numn(600_000)), block: 963_000},
        ],
        'votes'
    ),
    noPivotal
)

// 700K nays hold 600K ayes under half, without them the tally passes
const nayAhead = [
    {...standard(PEOPLE[0], true, 'Locked1x', numn(600_000)), block: 962_000},
    {...standard(PEOPLE[4], false, 'Locked1x', numn(700_000)), block: 963_000},
]
export const PivotalWhileFailing = withPlay(cast(deciding(35, 'Nays hold a live tally under its curve'), nayAhead, 'votes', {}, [], {group: 'nay'}), pivotalTip('Spamlord', 'Starts passing without this vote'))

export const PivotalWhenRejected = withPlay(cast({...curated(1), id: '36', index: 36}, nayAhead, 'votes', {}, [], {group: 'nay'}), pivotalTip('Spamlord', "Wouldn't have failed without this vote"))

export const PivotalWhenApproved = withPlay(
    cast({...curated(0), id: '37', index: 37}, [{...standard(PEOPLE[0], true, 'Locked1x', numn(1_000_000)), block: 560_000}], 'votes'),
    pivotalTip('Polaris Guild', "Wouldn't have passed without this vote")
)

// a cancelled referendum's tally is never weighed again, so nothing marks it
export const PivotalWhenCancelled = withPlay(cast({...curated(2), id: '38', index: 38}, [{...standard(PEOPLE[0], true, 'Locked1x', numn(1_000_000)), block: 645_000}], 'votes'), noPivotal)
