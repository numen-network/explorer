import {verdictOf} from '@/components/JudgementBadge'
import {chainProps, type ChainProps} from '@/lib/chain'
import {isH160, isH256} from '@/lib/evm'
import {pairLabel} from '@/lib/evmLabels'
import {trackLabel} from '@/lib/format'
import {
    searchAccountById,
    searchBountyByIndex,
    searchByNumber,
    searchEvmAddress,
    searchExtrinsicAt,
    searchLookups,
    searchNames,
    searchReferendumByIndex,
    type AccountRef,
    type NftCollectionHit,
    type SearchBountyHit,
    type SearchExtrinsicHit,
    type SearchReferendumHit,
    type TokenHit,
} from '@/lib/gql'
import {identityInfoJson, identityLabel} from '@/lib/identity'
import {phaseOf} from '@/lib/referendum'
import {matchSnippet, parseExtrinsicId, parseGovernanceShortcut, parseInt32} from '@/lib/search'
import {SUGGEST_LIMIT, type SearchSuggestResponse, type SuggestGroup, type SuggestItem} from '@/lib/searchSuggest'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'

const MAX_QUERY_LEN = 256

function uniqueBy<T, K>(items: T[], key: (item: T) => K): T[] {
    const seen = new Set<K>()
    return items.filter(item => {
        const k = key(item)
        if (seen.has(k)) return false
        seen.add(k)
        return true
    })
}

function searchTabHref(q: string, tab: string): string {
    return `/search?${new URLSearchParams({q, tab})}`
}

function accountItem(hex: string, acc: AccountRef | null, ss58: number, href?: string, note?: string): SuggestItem {
    const addr = ss58Encode(hex, ss58)
    const label = identityLabel(acc ?? undefined) ?? null
    const username = acc?.username && acc.username !== label ? acc.username : null
    return {
        kind: 'account',
        id: `acc:${hex}:${note ?? ''}`,
        href: href ?? `/account/${addr}`,
        hex,
        addr,
        label,
        username,
        verdict: verdictOf(identityInfoJson(acc ?? undefined)),
        note,
    }
}

function tokenItem(t: TokenHit): SuggestItem {
    return {kind: 'token', id: `tok:${t.id}`, href: `/token/${t.id}`, address: t.id, name: t.name, symbol: t.symbol, pairLabel: pairLabel(t)}
}

function nftItem(c: NftCollectionHit): SuggestItem {
    return {kind: 'nft', id: `nft:${c.id}`, href: `/nft/${c.id}`, address: c.id, name: c.name, symbol: c.symbol, standard: c.standard}
}

function referendumItem(r: SearchReferendumHit, highlight: string, href?: string, note?: string): SuggestItem {
    const rawTitle = r.title ?? `[${trackLabel(r.track.name)}] Referendum #${r.index}`
    const title = highlight ? (matchSnippet(rawTitle, highlight) ?? rawTitle) : rawTitle
    const excerpt = highlight ? matchSnippet(r.description, highlight) : null
    return {
        kind: 'referendum',
        id: `ref:${r.index}:${note ?? ''}`,
        href: href ?? `/referendum/${r.index}`,
        index: r.index,
        title,
        excerpt,
        track: trackLabel(r.track.name),
        phase: phaseOf(r),
        note,
    }
}

function bountyItem(b: SearchBountyHit, highlight: string): SuggestItem {
    const label = b.description ? (highlight ? (matchSnippet(b.description, highlight) ?? b.description) : b.description) : `Bounty #${b.index}`
    return {kind: 'bounty', id: `bty:${b.index}`, href: `/bounty/${b.index}`, index: b.index, label, value: b.value, status: b.status}
}

function extrinsicItem(x: SearchExtrinsicHit, href: string): SuggestItem {
    return {
        kind: 'extrinsic',
        id: `ext:${x.id}`,
        href,
        height: x.block.height,
        indexInBlock: x.indexInBlock,
        pallet: x.pallet,
        method: x.method,
        success: x.success,
    }
}

function nameGroups(
    q: string,
    found: Awaited<ReturnType<typeof searchNames>>,
    ss58: number,
    allowMore: boolean,
    exact?: {referendum?: SearchReferendumHit; bounty?: SearchBountyHit}
): SuggestGroup[] {
    const groups: SuggestGroup[] = []

    if (found.accountCount.totalCount > 0) {
        groups.push({
            key: 'accounts',
            label: 'Accounts',
            total: found.accountCount.totalCount,
            moreHref: allowMore && found.accountCount.totalCount > found.accounts.length ? searchTabHref(q, 'accounts') : null,
            items: found.accounts.map(a => accountItem(a.id, a, ss58)),
        })
    }

    const assetTotal = found.tokenCount.totalCount + found.nftCollectionCount.totalCount
    const assetItems = [...found.tokens.map(tokenItem), ...found.nftCollections.map(nftItem)]
    if (assetTotal > 0 && assetItems.length > 0) {
        groups.push({
            key: 'tokens',
            label: 'Tokens',
            total: assetTotal,
            moreHref: allowMore && assetTotal > assetItems.length ? searchTabHref(q, 'tokens') : null,
            items: assetItems,
        })
    }

    const exactRef = exact?.referendum
    const refs = exactRef ? [exactRef, ...found.referendums.filter(r => r.index !== exactRef.index)].slice(0, SUGGEST_LIMIT) : found.referendums
    const refExtra = exactRef && !found.referendums.some(r => r.index === exactRef.index) ? 1 : 0
    const refTotal = found.referendumCount.totalCount + refExtra
    if (refs.length > 0) {
        groups.push({
            key: 'referenda',
            label: 'Referenda',
            total: refTotal,
            moreHref: allowMore && refTotal > refs.length ? searchTabHref(q, 'referenda') : null,
            items: refs.map(r => referendumItem(r, q)),
        })
    }

    const exactBounty = exact?.bounty
    const bounties = exactBounty ? [exactBounty, ...found.bounties.filter(b => b.index !== exactBounty.index)].slice(0, SUGGEST_LIMIT) : found.bounties
    const bountyExtra = exactBounty && !found.bounties.some(b => b.index === exactBounty.index) ? 1 : 0
    const bountyTotal = found.bountyCount.totalCount + bountyExtra
    if (bounties.length > 0) {
        groups.push({
            key: 'bounties',
            label: 'Bounties',
            total: bountyTotal,
            moreHref: allowMore && bountyTotal > bounties.length ? searchTabHref(q, 'bounties') : null,
            items: bounties.map(b => bountyItem(b, q)),
        })
    }

    return groups
}

async function suggestHash(hex: string, ss58: number): Promise<{groups: SuggestGroup[]; allHref: string | null}> {
    const hit = await searchLookups(hex)
    const groups: SuggestGroup[] = []

    if (hit.byHash[0]) {
        const b = hit.byHash[0]
        groups.push({key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [{kind: 'block', id: `blk:${b.height}`, href: `/block/${b.height}`, height: b.height, hash: b.hash}]})
    }
    if (hit.ext[0]) {
        groups.push({key: 'extrinsics', label: 'Extrinsics', total: 1, moreHref: null, items: [extrinsicItem(hit.ext[0], `/extrinsic/${hex}`)]})
    }
    if (hit.evm[0]) {
        const tx = hit.evm[0]
        groups.push({
            key: 'evmTxs',
            label: 'EVM Transactions',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmTx', id: `tx:${tx.id}`, href: `/tx/${tx.id}`, hash: tx.id, height: tx.block.height, success: tx.success}],
        })
    }

    const proposalIds = new Set(hit.proposalRefs.map(r => r.index))
    const textRefs = uniqueBy(
        hit.textActions.map(a => a.referendum).filter(r => !proposalIds.has(r.index)),
        r => r.index
    ).sort((a, b) => b.index - a.index)
    const refItems = [
        ...hit.proposalRefs.map(r => referendumItem(r, '')),
        ...textRefs.map(r => referendumItem(r, '', `/referendum/${r.index}?tab=text`, 'Text')),
    ]
    const refTotal = refItems.length
    if (refTotal > 0) {
        groups.push({
            key: 'referenda',
            label: 'Referenda',
            total: refTotal,
            moreHref: refTotal > SUGGEST_LIMIT ? searchTabHref(hex, 'referenda') : null,
            items: refItems.slice(0, SUGGEST_LIMIT),
        })
    }

    const multisigs = uniqueBy(hit.multisigs.map(m => m.multisig), a => a.id)
    const multisigIds = new Set(multisigs.map(a => a.id))
    const accountItems =
        hit.multisigs.length === 1
            ? [accountItem(hit.multisigs[0].multisig.id, hit.multisigs[0].multisig, ss58, `/multisig/${encodeURIComponent(hit.multisigs[0].id)}`, 'Multisig')]
            : multisigs.map(a => accountItem(a.id, a, ss58, `/account/${ss58Encode(a.id, ss58)}?tab=multisig`, 'Multisig'))
    if (hit.acc && !multisigIds.has(hit.acc.id)) accountItems.push(accountItem(hit.acc.id, hit.acc, ss58))
    if (accountItems.length > 0) {
        groups.push({
            key: 'accounts',
            label: 'Accounts',
            total: accountItems.length,
            moreHref: accountItems.length > SUGGEST_LIMIT ? searchTabHref(hex, 'accounts') : null,
            items: accountItems.slice(0, SUGGEST_LIMIT),
        })
    }

    if (hit.preimages[0]) {
        groups.push({
            key: 'preimages',
            label: 'Preimages',
            total: 1,
            moreHref: null,
            items: [{kind: 'preimage', id: `pre:${hex}`, href: `/preimages?q=${hex}`, hash: hex}],
        })
    }

    const multiHashSearch = !hit.byHash[0] && !hit.ext[0] && !hit.evm[0] && (hit.proposalRefs.length > 1 || textRefs.length > 1 || multisigs.length > 1)
    return {groups, allHref: multiHashSearch ? `/search?q=${encodeURIComponent(hex)}` : null}
}

async function suggestH160(addr: string): Promise<SuggestGroup[]> {
    const hit = await searchEvmAddress(addr)
    const groups: SuggestGroup[] = []
    const assets: SuggestItem[] = [...hit.tokens.map(tokenItem), ...hit.nftCollections.map(nftItem)]
    if (assets.length > 0) groups.push({key: 'tokens', label: 'Tokens', total: assets.length, moreHref: null, items: assets})

    const evm = hit.evmAddresses[0]
    if (evm || assets.length === 0) {
        const isContract = evm?.isContract ?? false
        groups.push({
            key: isContract ? 'contracts' : 'evmAddresses',
            label: isContract ? 'Contracts' : 'EVM Addresses',
            total: 1,
            moreHref: null,
            items: [{kind: 'evmAddress', id: `evm:${addr}`, href: `/address/${addr}`, address: addr, isContract}],
        })
    }
    return groups
}

async function resolveSuggestions(q: string, chain: ChainProps): Promise<SearchSuggestResponse> {
    const base = {query: q, decimals: chain.decimals, symbol: chain.symbol}
    const finish = (groups: SuggestGroup[], highlight: string, allHref: string | null): SearchSuggestResponse => {
        const total = groups.reduce((sum, g) => sum + g.total, 0)
        return {...base, highlight, groups, total, allHref: total > 1 ? allHref : null}
    }

    const extId = parseExtrinsicId(q)
    if (extId) {
        const hit = await searchExtrinsicAt(extId.height, extId.index)
        if (hit) {
            return finish(
                [{key: 'extrinsics', label: 'Extrinsics', total: 1, moreHref: null, items: [extrinsicItem(hit, `/extrinsic/${extId.height}-${extId.index}`)]}],
                '',
                null
            )
        }
        const found = await searchNames(q, {limit: SUGGEST_LIMIT, offset: 0})
        return finish(nameGroups(q, found, chain.ss58, false), q, null)
    }

    const height = parseInt32(q)
    if (height != null) {
        const [exact, found] = await Promise.all([searchByNumber(height), searchNames(q, {limit: SUGGEST_LIMIT, offset: 0})])
        const groups: SuggestGroup[] = []
        if (exact.blocks[0]) {
            const b = exact.blocks[0]
            groups.push({key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [{kind: 'block', id: `blk:${b.height}`, href: `/block/${b.height}`, height: b.height, hash: b.hash}]})
        }
        groups.push(...nameGroups(q, found, chain.ss58, false, {referendum: exact.referendums[0], bounty: exact.bounties[0]}))
        return finish(groups, q, null)
    }

    const shortcut = parseGovernanceShortcut(q)
    if (shortcut) {
        if (shortcut.kind === 'referendum') {
            const hit = await searchReferendumByIndex(shortcut.index)
            const groups = hit ? [{key: 'referenda', label: 'Referenda', total: 1, moreHref: null, items: [referendumItem(hit, '')]}] : []
            return finish(groups, '', null)
        }
        const hit = await searchBountyByIndex(shortcut.index)
        const groups = hit ? [{key: 'bounties', label: 'Bounties', total: 1, moreHref: null, items: [bountyItem(hit, '')]}] : []
        return finish(groups, '', null)
    }

    if (isH160(q)) return finish(await suggestH160(q.toLowerCase()), '', null)

    if (isH256(q)) {
        const {groups, allHref} = await suggestHash(q.toLowerCase(), chain.ss58)
        return finish(groups, '', allHref)
    }

    const ss58Hex = ss58TryDecode(q)
    if (ss58Hex) {
        const acc = await searchAccountById(ss58Hex)
        return finish([{key: 'accounts', label: 'Accounts', total: 1, moreHref: null, items: [accountItem(ss58Hex, acc, chain.ss58)]}], '', null)
    }

    const found = await searchNames(q, {limit: SUGGEST_LIMIT, offset: 0})
    const groups = nameGroups(q, found, chain.ss58, true)
    return finish(groups, q, `/search?q=${encodeURIComponent(q)}`)
}

export async function GET(request: Request) {
    const q = (new URL(request.url).searchParams.get('q') ?? '').trim()
    if (!q || q.length > MAX_QUERY_LEN) {
        return Response.json(
            {query: q, highlight: '', groups: [], total: 0, allHref: null, decimals: 0, symbol: ''} satisfies SearchSuggestResponse,
            {headers: {'cache-control': 'no-store'}}
        )
    }
    const chain = await chainProps()
    const body = await resolveSuggestions(q, chain)
    return Response.json(body, {headers: {'cache-control': 'no-store'}})
}
