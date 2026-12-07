import {verdictOf} from '@/components/JudgementBadge'
import {chainProps, type ChainProps} from '@/lib/chain'
import {pairLabel} from '@/lib/evmLabels'
import {trackLabel} from '@/lib/format'
import {
    nftItemMeta,
    searchAccountById,
    searchBlockByHeight,
    searchBountyByIndex,
    searchByNumber,
    searchChildBountyById,
    searchEventAt,
    searchEvmAddress,
    searchExtrinsicAt,
    searchHeightIndex,
    searchHexPrefix,
    searchLookups,
    searchMultisigOpById,
    searchNames,
    searchReferendumByIndex,
    searchRegistrarByIndex,
    searchRuntimeBySpec,
    searchSelector,
    searchSessionByIndex,
    searchSpendsByIndex,
    searchTrackByIndex,
    type AccountRef,
    type CallKindRow,
    type NftCollectionHit,
    type SearchAccountHit,
    type SearchBlockHit,
    type SearchBountyHit,
    type SearchChildBountyHit,
    type SearchEventHit,
    type SearchEvmTxHit,
    type SearchExtrinsicHit,
    type SearchPreimageHit,
    type SearchReferendumHit,
    type SearchRegistrarHit,
    type SearchRuntimeVersionHit,
    type SearchScheduledTaskHit,
    type SearchSessionHit,
    type SearchSpendHit,
    type SearchTrackHit,
    type TokenHit,
} from '@/lib/gql'
import {identityInfoJson, identityLabel} from '@/lib/identity'
import {phaseOf} from '@/lib/referendum'
import {loadRuntimes} from '@/lib/runtime'
import {
    isRawHexPayload,
    matchedIdentityField,
    matchSnippet,
    nextHexPrefix,
    normalizeH160,
    normalizeH256,
    parseFormattedInt32,
    parseHeightIndex,
    parseHexPrefix,
    parseMultisigOpQuery,
    parseNftItemQuery,
    parseSearchShortcut,
    parseSelector,
} from '@/lib/search'
import {
    matchCharts,
    matchPages,
    matchRuntimeConstants,
    matchStaticContracts,
    matchVerifiedContracts,
    matchWellKnownAccounts,
    resolveEvmContractLabel,
    resolveSelectorLabel,
    resolveTopicLabel,
    type ContractSearchHit,
} from '@/lib/searchCatalog'
import {SUGGEST_LIMIT, type SearchSuggestResponse, type SuggestGroup, type SuggestItem} from '@/lib/searchSuggest'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'

const MAX_QUERY_LEN = 256
const MAX_RAW_HEX_LEN = 4096
const AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS = 450
const COMPACT_GROUP_LIMIT = 3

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

function accountItem(
    hex: string,
    acc: SearchAccountHit | AccountRef | null,
    ss58: number,
    opts: {href?: string; note?: string; emoji?: string; labelOverride?: string; usernameOverride?: string | null; highlight?: string} = {}
): SuggestItem {
    const addr = ss58Encode(hex, ss58)
    const label = opts.labelOverride ?? identityLabel(acc ?? undefined) ?? null
    const rawUsername = opts.usernameOverride !== undefined ? opts.usernameOverride : (acc?.username ?? null)
    const username = rawUsername && rawUsername !== label ? rawUsername : null
    const matchedField = opts.highlight && acc ? matchedIdentityField(acc, opts.highlight) : null
    return {
        kind: 'account',
        id: `acc:${hex}:${opts.note ?? ''}:${username ?? ''}`,
        href: opts.href ?? `/account/${addr}`,
        hex,
        addr,
        label,
        username,
        verdict: verdictOf(identityInfoJson(acc ?? undefined)),
        emoji: opts.emoji,
        note: opts.note,
        matchedField,
    }
}

function blockItem(b: SearchBlockHit, note?: string): SuggestItem {
    return {kind: 'block', id: `blk:${b.height}:${note ?? ''}`, href: `/block/${b.height}`, height: b.height, hash: b.hash, note}
}

function blockMatchNote(b: SearchBlockHit, hex: string): string | undefined {
    if (b.hash.toLowerCase() === hex) return undefined
    if (b.evmHash?.toLowerCase() === hex) return 'EVM hash'
    if (b.workHash?.toLowerCase() === hex) return 'Work hash'
    if (b.nonce?.toLowerCase() === hex) return 'PoW nonce'
    return undefined
}

function blockPrefixNote(b: SearchBlockHit, prefix: string): string | undefined {
    if (b.hash.toLowerCase().startsWith(prefix)) return undefined
    if (b.evmHash?.toLowerCase().startsWith(prefix)) return 'EVM hash'
    if (b.workHash?.toLowerCase().startsWith(prefix)) return 'Work hash'
    return undefined
}

function tokenItem(t: TokenHit): SuggestItem {
    return {kind: 'token', id: `tok:${t.id}`, href: `/token/${t.id}`, address: t.id, name: t.name, symbol: t.symbol, pairLabel: pairLabel(t)}
}

function nftItem(c: NftCollectionHit): SuggestItem {
    return {kind: 'nft', id: `nft:${c.id}`, href: `/nft/${c.id}`, address: c.id, name: c.name, symbol: c.symbol, standard: c.standard}
}

function contractItem(c: ContractSearchHit, href?: string): SuggestItem {
    return {
        kind: 'evmAddress',
        id: `ctr:${c.address}:${c.note ?? ''}`,
        href: href ?? `/address/${c.address}`,
        address: c.address,
        isContract: true,
        label: c.label,
        emoji: c.emoji,
        verified: c.verified,
        note: c.note,
    }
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

function childBountyItem(c: SearchChildBountyHit, highlight: string): SuggestItem {
    const fallback = `Child bounty #${c.parent.index}-${c.childIndex}`
    const label = c.description ? (highlight ? (matchSnippet(c.description, highlight) ?? c.description) : c.description) : fallback
    return {
        kind: 'bounty',
        id: `cbty:${c.id}`,
        href: `/bounty/${c.parent.index}?tab=children`,
        index: c.parent.index,
        childIndex: c.childIndex,
        label,
        value: c.value,
        status: c.status,
    }
}

function extrinsicItem(x: SearchExtrinsicHit, href?: string): SuggestItem {
    return {
        kind: 'extrinsic',
        id: `ext:${x.id}`,
        href: href ?? `/extrinsic/${x.block.height}-${x.indexInBlock}`,
        height: x.block.height,
        indexInBlock: x.indexInBlock,
        pallet: x.pallet,
        method: x.method,
        success: x.success,
    }
}

function eventItem(e: SearchEventHit): SuggestItem {
    return {
        kind: 'event',
        id: `ev:${e.id}`,
        href: `/event/${e.block.height}-${e.indexInBlock}`,
        height: e.block.height,
        indexInBlock: e.indexInBlock,
        pallet: e.pallet,
        method: e.method,
        phase: e.phase,
    }
}

function evmTxItem(tx: SearchEvmTxHit, method?: string | null): SuggestItem {
    return {kind: 'evmTx', id: `tx:${tx.id}`, href: `/tx/${tx.id}`, hash: tx.id, height: tx.block.height, success: tx.success, method}
}

function preimageItem(p: SearchPreimageHit): SuggestItem {
    return {kind: 'preimage', id: `pre:${p.id}`, href: `/preimages?q=${p.hash}`, hash: p.hash, title: p.title, status: p.status}
}

function scheduledTaskItem(t: SearchScheduledTaskHit): SuggestItem {
    const href = t.referendum ? `/referendum/${t.referendum.index}` : t.status === 'Scheduled' ? '/scheduler' : '/scheduler?tab=executed'
    const call = t.callPallet && t.callMethod ? `${t.callPallet}.${t.callMethod}` : null
    return {kind: 'scheduledTask', id: `tsk:${t.id}`, href, when: t.when, index: t.index, status: t.status, call, referendumIndex: t.referendum?.index ?? null}
}

function trackItem(t: SearchTrackHit): SuggestItem {
    return {kind: 'track', id: `trk:${t.id}`, href: `/governance?track=${t.id}`, index: t.index, name: trackLabel(t.name), maxSpend: t.maxSpend}
}

function runtimeVersionItem(v: SearchRuntimeVersionHit, note?: string): SuggestItem {
    return {
        kind: 'runtimeVersion',
        id: `rtv:${v.specVersion}:${note ?? ''}`,
        href: '/runtime?tab=upgrades',
        specVersion: v.specVersion,
        specName: v.specName,
        firstBlock: v.firstBlock,
        note,
    }
}

function sessionItem(s: SearchSessionHit): SuggestItem {
    return {
        kind: 'session',
        id: `ses:${s.index}`,
        href: '/validators?tab=sessions',
        index: s.index,
        startBlock: s.startBlock,
        endBlock: s.endBlock,
        validatorCount: s.validatorCount,
    }
}

function registrarItem(r: SearchRegistrarHit, ss58: number): SuggestItem {
    const addr = r.account ? ss58Encode(r.account.id, ss58) : null
    return {
        kind: 'registrar',
        id: `reg:${r.index}`,
        href: '/identity?tab=registrars',
        index: r.index,
        accountLabel: identityLabel(r.account ?? undefined) ?? null,
        addr,
        retired: r.retiredAt != null,
    }
}

function spendItem(s: SearchSpendHit): SuggestItem {
    return {
        kind: 'spend',
        id: `spd:${s.id}`,
        href: s.referendum ? `/referendum/${s.referendum.index}` : '/treasury',
        spendId: s.id,
        amount: s.amount,
        status: s.status,
        referendumIndex: s.referendum?.index ?? null,
    }
}

function callKindItem(c: CallKindRow): SuggestItem {
    return {
        kind: 'callKind',
        id: `call:${c.id}`,
        href: `/extrinsics?${new URLSearchParams({pallet: c.pallet, method: c.method})}`,
        pallet: c.pallet,
        method: c.method,
    }
}

function eventKindItem(e: CallKindRow): SuggestItem {
    return {
        kind: 'eventKind',
        id: `evk:${e.id}`,
        href: `/events?${new URLSearchParams({pallet: e.pallet, method: e.method})}`,
        pallet: e.pallet,
        method: e.method,
    }
}

function compactGroups(groups: SuggestGroup[], q: string, allowMore: boolean): SuggestGroup[] {
    const cap = groups.length >= 4 ? COMPACT_GROUP_LIMIT : SUGGEST_LIMIT
    return groups.map(g => {
        const items = g.items.slice(0, cap)
        const moreHref = allowMore && g.total > items.length ? (g.moreHref ?? searchTabHref(q, g.key)) : null
        return {...g, items, moreHref}
    })
}

async function nameGroups(
    q: string,
    found: Awaited<ReturnType<typeof searchNames>>,
    chain: ChainProps,
    allowMore: boolean,
    exact?: {
        referendum?: SearchReferendumHit
        bounty?: SearchBountyHit
        track?: SearchTrackHit
        runtimeVersion?: SearchRuntimeVersionHit
        session?: SearchSessionHit
        registrar?: SearchRegistrarHit
        spends?: SearchSpendHit[]
    },
    includeCatalog = true
): Promise<SuggestGroup[]> {
    const groups: SuggestGroup[] = []
    const primeHex = found.primeStates[0]?.account.id ?? null

    // Accounts: well-known system accounts + matched accounts + non-primary usernames + username authorities
    const wellKnownAccs = includeCatalog ? matchWellKnownAccounts(q, chain, primeHex) : []
    const accSeen = new Set<string>()
    const accItems: SuggestItem[] = []
    for (const wk of wellKnownAccs) {
        accSeen.add(wk.hex)
        accItems.push(accountItem(wk.hex, null, chain.ss58, {labelOverride: wk.label, emoji: wk.emoji, note: wk.note}))
    }
    for (const a of found.accounts) {
        const key = a.id.toLowerCase()
        if (accSeen.has(key)) continue
        accSeen.add(key)
        accItems.push(accountItem(a.id, a, chain.ss58, {highlight: q}))
    }
    let extraUsernameCount = 0
    for (const u of found.usernames) {
        const key = u.owner.id.toLowerCase()
        if (accSeen.has(key)) continue
        accSeen.add(key)
        extraUsernameCount += 1
        const note = u.status !== 'Active' ? u.status : undefined
        accItems.push(accountItem(u.owner.id, u.owner, chain.ss58, {usernameOverride: u.id, note, highlight: q}))
    }
    const authItems: SuggestItem[] = found.usernameAuthorities.map(a => ({
        kind: 'usernameAuthority',
        id: `uauth:${a.id}`,
        href: `/usernames?${new URLSearchParams({suffix: a.id})}`,
        suffix: a.id,
        usernameCount: a.usernameCount,
    }))
    const accountTotal = found.accountCount.totalCount + wellKnownAccs.length + extraUsernameCount + authItems.length
    if (accountTotal > 0 && (accItems.length > 0 || authItems.length > 0)) {
        const combined = [...accItems, ...authItems].slice(0, SUGGEST_LIMIT)
        groups.push({
            key: 'accounts',
            label: 'Accounts',
            total: accountTotal,
            moreHref: allowMore && accountTotal > combined.length ? searchTabHref(q, 'accounts') : null,
            items: combined,
        })
    }

    // Tokens & NFTs
    const assetTotal = found.tokenCount.totalCount + found.nftCollectionCount.totalCount
    const assetItems = [...found.tokens.map(tokenItem), ...found.nftCollections.map(nftItem)].slice(0, SUGGEST_LIMIT)
    if (assetTotal > 0 && assetItems.length > 0) {
        groups.push({
            key: 'tokens',
            label: 'Tokens',
            total: assetTotal,
            moreHref: allowMore && assetTotal > assetItems.length ? searchTabHref(q, 'tokens') : null,
            items: assetItems,
        })
    }

    // Contracts: well-known + precompiles + Sourcify verified contracts
    if (includeCatalog) {
        const staticContracts = matchStaticContracts(q, chain)
        const verifiedContracts = await matchVerifiedContracts(q, chain.evmChainId, AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS)
        const contracts = uniqueBy([...staticContracts, ...verifiedContracts], c => c.address)
        if (contracts.length > 0) {
            groups.push({
                key: 'contracts',
                label: 'Contracts',
                total: contracts.length,
                moreHref: allowMore && contracts.length > SUGGEST_LIMIT ? searchTabHref(q, 'contracts') : null,
                items: contracts.slice(0, SUGGEST_LIMIT).map(c => contractItem(c)),
            })
        }
    }

    // Referenda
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

    // Bounties & Child Bounties
    const exactBounty = exact?.bounty
    const bounties = exactBounty ? [exactBounty, ...found.bounties.filter(b => b.index !== exactBounty.index)].slice(0, SUGGEST_LIMIT) : found.bounties
    const bountyExtra = exactBounty && !found.bounties.some(b => b.index === exactBounty.index) ? 1 : 0
    const bountyTotal = found.bountyCount.totalCount + found.childBountyCount.totalCount + bountyExtra
    const bountyItems = [...bounties.map(b => bountyItem(b, q)), ...found.childBounties.map(c => childBountyItem(c, q))].slice(0, SUGGEST_LIMIT)
    if (bountyItems.length > 0) {
        groups.push({
            key: 'bounties',
            label: 'Bounties',
            total: bountyTotal,
            moreHref: allowMore && bountyTotal > bountyItems.length ? searchTabHref(q, 'bounties') : null,
            items: bountyItems,
        })
    }

    // Spends (exact number match)
    if (exact?.spends && exact.spends.length > 0) {
        groups.push({
            key: 'spends',
            label: 'Treasury Spends',
            total: exact.spends.length,
            moreHref: null,
            items: exact.spends.map(spendItem),
        })
    }

    // Preimages
    if (found.preimageCount.totalCount > 0 && found.preimages.length > 0) {
        groups.push({
            key: 'preimages',
            label: 'Preimages',
            total: found.preimageCount.totalCount,
            moreHref: allowMore && found.preimageCount.totalCount > found.preimages.length ? searchTabHref(q, 'preimages') : null,
            items: found.preimages.slice(0, SUGGEST_LIMIT).map(preimageItem),
        })
    }

    // Tracks
    const tracks = uniqueBy([...(exact?.track ? [exact.track] : []), ...found.tracks], t => t.id)
    if (tracks.length > 0) {
        groups.push({
            key: 'tracks',
            label: 'Tracks',
            total: tracks.length,
            moreHref: allowMore && tracks.length > SUGGEST_LIMIT ? searchTabHref(q, 'tracks') : null,
            items: tracks.slice(0, SUGGEST_LIMIT).map(trackItem),
        })
    }

    // Sessions & Registrars (exact number match)
    if (exact?.session) {
        groups.push({key: 'sessions', label: 'Sessions', total: 1, moreHref: null, items: [sessionItem(exact.session)]})
    }
    if (exact?.registrar) {
        groups.push({key: 'registrars', label: 'Registrars', total: 1, moreHref: null, items: [registrarItem(exact.registrar, chain.ss58)]})
    }

    // Calls & Events
    if (found.callKindCount.totalCount > 0 && found.callKinds.length > 0) {
        groups.push({
            key: 'calls',
            label: 'Calls',
            total: found.callKindCount.totalCount,
            moreHref: allowMore && found.callKindCount.totalCount > found.callKinds.length ? searchTabHref(q, 'calls') : null,
            items: found.callKinds.slice(0, SUGGEST_LIMIT).map(callKindItem),
        })
    }
    if (found.eventKindCount.totalCount > 0 && found.eventKinds.length > 0) {
        groups.push({
            key: 'events',
            label: 'Events',
            total: found.eventKindCount.totalCount,
            moreHref: allowMore && found.eventKindCount.totalCount > found.eventKinds.length ? searchTabHref(q, 'events') : null,
            items: found.eventKinds.slice(0, SUGGEST_LIMIT).map(eventKindItem),
        })
    }

    // Runtime versions & constants
    const runtimeVersions = uniqueBy([...(exact?.runtimeVersion ? [exact.runtimeVersion] : []), ...found.runtimeVersions], v => v.specVersion)
    const runtimeConstants = includeCatalog ? matchRuntimeConstants(q, chain) : []
    const runtimeTotal = runtimeVersions.length + runtimeConstants.length
    if (runtimeTotal > 0) {
        const items: SuggestItem[] = [
            ...runtimeVersions.map(v => runtimeVersionItem(v)),
            ...runtimeConstants.map(
                (c): SuggestItem => ({
                    kind: 'runtimeConstant',
                    id: `rtc:${c.id}`,
                    href: `/runtime?${new URLSearchParams({pallet: c.pallet, q: c.name})}`,
                    pallet: c.pallet,
                    name: c.name,
                    value: c.valueText,
                })
            ),
        ].slice(0, SUGGEST_LIMIT)
        groups.push({
            key: 'runtime',
            label: 'Runtime',
            total: runtimeTotal,
            moreHref: allowMore && runtimeTotal > items.length ? searchTabHref(q, 'runtime') : null,
            items,
        })
    }

    // Charts
    if (includeCatalog) {
        const charts = matchCharts(q)
        if (charts.length > 0) {
            groups.push({
                key: 'charts',
                label: 'Charts',
                total: charts.length,
                moreHref: allowMore && charts.length > SUGGEST_LIMIT ? searchTabHref(q, 'charts') : null,
                items: charts.slice(0, SUGGEST_LIMIT).map(c => ({
                    kind: 'chart',
                    id: `cht:${c.slug}`,
                    href: `/charts/${c.slug}`,
                    slug: c.slug,
                    title: c.title,
                    group: c.group,
                })),
            })
        }

        // Pages & Tools
        const pages = matchPages(q)
        if (pages.length > 0) {
            groups.push({
                key: 'pages',
                label: 'Pages',
                total: pages.length,
                moreHref: allowMore && pages.length > SUGGEST_LIMIT ? searchTabHref(q, 'pages') : null,
                items: pages.slice(0, SUGGEST_LIMIT).map(p => ({
                    kind: 'page',
                    id: `pg:${p.href}`,
                    href: p.href,
                    title: p.title,
                    section: p.section,
                })),
            })
        }
    }

    return compactGroups(groups, q, allowMore)
}

async function suggestHash(hex: string, chain: ChainProps): Promise<{groups: SuggestGroup[]; allHref: string | null}> {
    const hit = await searchLookups(hex)
    const groups: SuggestGroup[] = []

    if (hit.byHash.length > 0) {
        groups.push({
            key: 'blocks',
            label: 'Blocks',
            total: hit.byHash.length,
            moreHref: null,
            items: hit.byHash.slice(0, SUGGEST_LIMIT).map(b => blockItem(b, blockMatchNote(b, hex))),
        })
    }
    if (hit.ext.length > 0) {
        const extTotal = Math.max(hit.extCount.totalCount, hit.ext.length)
        groups.push({
            key: 'extrinsics',
            label: 'Extrinsics',
            total: extTotal,
            moreHref: extTotal > hit.ext.length ? `/extrinsic/${hex}` : null,
            items: hit.ext.slice(0, SUGGEST_LIMIT).map(x => extrinsicItem(x, extTotal === 1 ? `/extrinsic/${hex}` : `/extrinsic/${x.block.height}-${x.indexInBlock}`)),
        })
    }
    if (hit.evm[0]) {
        const tx = hit.evm[0]
        groups.push({
            key: 'evmTxs',
            label: 'EVM Transactions',
            total: 1,
            moreHref: null,
            items: [evmTxItem(tx)],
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
            ? [accountItem(hit.multisigs[0].multisig.id, hit.multisigs[0].multisig, chain.ss58, {href: `/multisig/${encodeURIComponent(hit.multisigs[0].id)}`, note: 'Multisig'})]
            : multisigs.map(a => accountItem(a.id, a, chain.ss58, {href: `/account/${ss58Encode(a.id, chain.ss58)}?tab=multisig`, note: 'Multisig'}))
    if (hit.acc && !multisigIds.has(hit.acc.id)) accountItems.push(accountItem(hit.acc.id, hit.acc, chain.ss58))
    if (accountItems.length > 0) {
        groups.push({
            key: 'accounts',
            label: 'Accounts',
            total: accountItems.length,
            moreHref: accountItems.length > SUGGEST_LIMIT ? searchTabHref(hex, 'accounts') : null,
            items: accountItems.slice(0, SUGGEST_LIMIT),
        })
    }

    if (hit.runtimeCode) {
        const rc = hit.runtimeCode
        const rtItems: SuggestItem[] = []
        if (rc.specVersion != null) {
            rtItems.push({
                kind: 'runtimeVersion',
                id: `rtc:${rc.id}`,
                href: '/runtime?tab=upgrades',
                specVersion: rc.specVersion,
                specName: rc.specName ?? 'Runtime',
                firstBlock: null,
                note: 'Code hash',
            })
        }
        for (const r of rc.referenda) {
            rtItems.push({
                kind: 'page',
                id: `rcref:${r.index}`,
                href: `/referendum/${r.index}`,
                title: r.title ? `#${r.index} · ${r.title}` : `Referendum #${r.index}`,
                section: 'Upgrade proposal',
            })
        }
        if (rtItems.length > 0) {
            groups.push({key: 'runtime', label: 'Runtime Code', total: rtItems.length, moreHref: null, items: rtItems.slice(0, SUGGEST_LIMIT)})
        }
    }

    if (hit.preimages[0]) {
        groups.push({
            key: 'preimages',
            label: 'Preimages',
            total: 1,
            moreHref: null,
            items: [preimageItem(hit.preimages[0])],
        })
    }

    if (hit.tasks.length > 0) {
        groups.push({
            key: 'scheduler',
            label: 'Scheduled Tasks',
            total: hit.tasks.length,
            moreHref: null,
            items: hit.tasks.slice(0, SUGGEST_LIMIT).map(scheduledTaskItem),
        })
    }

    const logAddrs = [...new Set(hit.logContracts.map(l => l.address.toLowerCase()))]
    if (logAddrs.length > 0) {
        const topicLabel = await resolveTopicLabel(hex, AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS)
        const contractItems = await Promise.all(
            logAddrs.slice(0, SUGGEST_LIMIT).map(async addr => {
                const resolved = await resolveEvmContractLabel(addr, chain, AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS)
                return {
                    kind: 'evmAddress' as const,
                    id: `logc:${addr}`,
                    href: `/address/${addr}?${new URLSearchParams({tab: 'events', event: hex})}`,
                    address: addr,
                    isContract: true,
                    label: resolved?.label ?? null,
                    emoji: resolved?.emoji,
                    verified: resolved?.verified,
                    note: topicLabel ?? 'Event topic',
                }
            })
        )
        groups.push({
            key: 'contracts',
            label: topicLabel ? `Event · ${topicLabel}` : 'Event Topic Contracts',
            total: logAddrs.length,
            moreHref: logAddrs.length > SUGGEST_LIMIT ? searchTabHref(hex, 'contracts') : null,
            items: contractItems,
        })
    }

    const multiHashSearch = !hit.byHash[0] && !hit.ext[0] && !hit.evm[0] && (hit.proposalRefs.length > 1 || textRefs.length > 1 || multisigs.length > 1 || logAddrs.length > 1)
    return {groups, allHref: multiHashSearch ? `/search?q=${encodeURIComponent(hex)}` : null}
}

async function suggestH160(addr: string, chain: ChainProps): Promise<SuggestGroup[]> {
    const [hit, resolved] = await Promise.all([searchEvmAddress(addr), resolveEvmContractLabel(addr, chain, AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS)])
    const groups: SuggestGroup[] = []

    const assets: SuggestItem[] = [...hit.tokens.map(tokenItem), ...hit.nftCollections.map(nftItem)]
    if (assets.length > 0) groups.push({key: 'tokens', label: 'Tokens', total: assets.length, moreHref: null, items: assets})

    const evm = hit.evmAddresses[0]
    if (evm || assets.length === 0 || resolved) {
        const isContract = evm?.isContract ?? Boolean(resolved)
        groups.push({
            key: isContract ? 'contracts' : 'evmAddresses',
            label: isContract ? 'Contracts' : 'EVM Addresses',
            total: 1,
            moreHref: null,
            items: [
                {
                    kind: 'evmAddress',
                    id: `evm:${addr}`,
                    href: `/address/${addr}`,
                    address: addr,
                    isContract,
                    label: resolved?.label ?? null,
                    emoji: resolved?.emoji,
                    verified: resolved?.verified,
                },
            ],
        })
    }

    if (hit.accounts.length > 0) {
        groups.push({
            key: 'accounts',
            label: 'Mapped Accounts',
            total: hit.accounts.length,
            moreHref: null,
            items: hit.accounts.map(a => accountItem(a.id, a, chain.ss58, {note: 'Mapped'})),
        })
    }

    const ownIds = new Set(hit.tokens.map(t => t.id.toLowerCase()))
    const pairs = hit.pairs.filter(p => !ownIds.has(p.id.toLowerCase()))
    if (pairs.length > 0) {
        groups.push({
            key: 'pools',
            label: 'LP Pairs',
            total: pairs.length,
            moreHref: null,
            items: pairs.map(tokenItem),
        })
    }

    return groups
}

async function suggestHexPrefix(prefix: string, raw: string, chain: ChainProps, selector?: string): Promise<{groups: SuggestGroup[]; allHref: string | null}> {
    const next = nextHexPrefix(prefix)
    const [prefixHits, selectorHits, selectorLabel] = await Promise.all([
        searchHexPrefix(prefix, next, {limit: SUGGEST_LIMIT, offset: 0}),
        selector ? searchSelector(selector, {limit: SUGGEST_LIMIT, offset: 0}) : Promise.resolve(null),
        selector ? resolveSelectorLabel(selector, AUTOCOMPLETE_EXTERNAL_TIMEOUT_MS) : Promise.resolve(null),
    ])

    const groups: SuggestGroup[] = []

    if (selectorHits && selectorHits.conn.totalCount > 0) {
        groups.push({
            key: 'transactions',
            label: selectorLabel ? `Method · ${selectorLabel}` : 'EVM Transactions',
            total: selectorHits.conn.totalCount,
            moreHref: selectorHits.conn.totalCount > selectorHits.evmTransactions.length ? searchTabHref(raw, 'transactions') : null,
            items: selectorHits.evmTransactions.map(tx => evmTxItem(tx, selectorLabel)),
        })
    }

    const assetTotal = prefixHits.tokenCount.totalCount + prefixHits.nftCollectionCount.totalCount
    const assetItems = [...prefixHits.tokens.map(tokenItem), ...prefixHits.nftCollections.map(nftItem)].slice(0, SUGGEST_LIMIT)
    if (assetItems.length > 0) {
        groups.push({
            key: 'tokens',
            label: 'Tokens',
            total: assetTotal,
            moreHref: assetTotal > assetItems.length ? searchTabHref(raw, 'tokens') : null,
            items: assetItems,
        })
    }

    if (prefixHits.evmAddresses.length > 0) {
        const items: SuggestItem[] = prefixHits.evmAddresses.map(e => ({
            kind: 'evmAddress',
            id: `evmp:${e.id}`,
            href: `/address/${e.id}`,
            address: e.id,
            isContract: e.isContract,
        }))
        groups.push({
            key: 'contracts',
            label: 'EVM Addresses',
            total: prefixHits.evmAddressCount.totalCount,
            moreHref: prefixHits.evmAddressCount.totalCount > items.length ? searchTabHref(raw, 'contracts') : null,
            items,
        })
    }

    if (prefixHits.accounts.length > 0) {
        groups.push({
            key: 'accounts',
            label: 'Accounts',
            total: prefixHits.accountCount.totalCount,
            moreHref: prefixHits.accountCount.totalCount > prefixHits.accounts.length ? searchTabHref(raw, 'accounts') : null,
            items: prefixHits.accounts.map(a => accountItem(a.id, a, chain.ss58)),
        })
    }

    if (prefixHits.evmTransactions.length > 0 && !selector) {
        groups.push({
            key: 'transactions',
            label: 'EVM Transactions',
            total: prefixHits.evmTxCount.totalCount,
            moreHref: prefixHits.evmTxCount.totalCount > prefixHits.evmTransactions.length ? searchTabHref(raw, 'transactions') : null,
            items: prefixHits.evmTransactions.map(tx => evmTxItem(tx)),
        })
    }

    if (prefixHits.blocks.length > 0) {
        groups.push({
            key: 'blocks',
            label: 'Blocks',
            total: prefixHits.blocks.length,
            moreHref: null,
            items: prefixHits.blocks.map(b => blockItem(b, blockPrefixNote(b, prefix))),
        })
    }

    if (prefixHits.extrinsics.length > 0) {
        groups.push({
            key: 'extrinsics',
            label: 'Extrinsics',
            total: prefixHits.extrinsics.length,
            moreHref: null,
            items: prefixHits.extrinsics.map(x => extrinsicItem(x)),
        })
    }

    if (prefixHits.preimages.length > 0) {
        groups.push({
            key: 'preimages',
            label: 'Preimages',
            total: prefixHits.preimageCount.totalCount,
            moreHref: prefixHits.preimageCount.totalCount > prefixHits.preimages.length ? searchTabHref(raw, 'preimages') : null,
            items: prefixHits.preimages.map(preimageItem),
        })
    }

    if (groups.length === 0 && isRawHexPayload(raw)) {
        groups.push({
            key: 'tools',
            label: 'Tools',
            total: 1,
            moreHref: null,
            items: [{kind: 'decodeTool', id: `dec:${raw}`, href: `/tools?${new URLSearchParams({tab: 'decode', hex: raw})}`, hex: raw}],
        })
    }

    const compacted = compactGroups(groups, raw, true)
    const hasSearchable = compacted.some(g => ['accounts', 'tokens', 'contracts', 'transactions', 'preimages'].includes(g.key))
    return {groups: compacted, allHref: hasSearchable ? `/search?q=${encodeURIComponent(raw)}` : null}
}

async function resolveSuggestions(q: string, chain: ChainProps): Promise<SearchSuggestResponse> {
    const base = {query: q, decimals: chain.decimals, symbol: chain.symbol}
    const finish = (groups: SuggestGroup[], highlight: string, allHref: string | null): SearchSuggestResponse => {
        const total = groups.reduce((sum, g) => sum + g.total, 0)
        return {...base, highlight, groups, total, allHref: total > 1 ? allHref : null}
    }

    const msigId = parseMultisigOpQuery(q)
    if (msigId) {
        const op = await searchMultisigOpById(msigId)
        if (op) {
            return finish(
                [
                    {
                        key: 'multisig',
                        label: 'Multisig',
                        total: 1,
                        moreHref: null,
                        items: [
                            {
                                kind: 'multisigOp',
                                id: `msig:${op.id}`,
                                href: `/multisig/${encodeURIComponent(op.id)}`,
                                opId: op.id,
                                status: op.status,
                                threshold: op.threshold,
                                approvals: op.approvals.length,
                                call: op.call ? `${op.call.pallet}.${op.call.method}` : null,
                            },
                        ],
                    },
                ],
                '',
                null
            )
        }
        return finish([], '', null)
    }

    const nftQuery = parseNftItemQuery(q)
    if (nftQuery) {
        const meta = await nftItemMeta(nftQuery.address, nftQuery.tokenId)
        if (meta.nftCollectionById && meta.nftTokenById) {
            return finish(
                [
                    {
                        key: 'tokens',
                        label: 'NFT Item',
                        total: 1,
                        moreHref: null,
                        items: [
                            {
                                kind: 'nftItem',
                                id: `nfti:${nftQuery.address}:${nftQuery.tokenId}`,
                                href: `/nft/${nftQuery.address}/${nftQuery.tokenId}`,
                                address: nftQuery.address,
                                tokenId: nftQuery.tokenId,
                                collectionName: meta.nftCollectionById.name,
                                standard: meta.nftCollectionById.standard,
                            },
                        ],
                    },
                ],
                '',
                null
            )
        }
        return finish([], '', null)
    }

    const heightIdx = parseHeightIndex(q)
    if (heightIdx) {
        const hit = await searchHeightIndex(heightIdx.height, heightIdx.index)
        const groups: SuggestGroup[] = []
        if (hit.extrinsics[0]) {
            groups.push({
                key: 'extrinsics',
                label: 'Extrinsics',
                total: 1,
                moreHref: null,
                items: [extrinsicItem(hit.extrinsics[0], `/extrinsic/${heightIdx.height}-${heightIdx.index}`)],
            })
        }
        if (hit.events[0]) {
            groups.push({key: 'events', label: 'Events', total: 1, moreHref: null, items: [eventItem(hit.events[0])]})
        }
        if (hit.childBountyById) {
            groups.push({key: 'bounties', label: 'Child Bounties', total: 1, moreHref: null, items: [childBountyItem(hit.childBountyById, '')]})
        }
        if (groups.length > 0) return finish(groups, '', null)
        const found = await searchNames(q, {limit: SUGGEST_LIMIT, offset: 0})
        return finish(await nameGroups(q, found, chain, false, undefined, false), q, null)
    }

    const num = parseFormattedInt32(q)
    if (num != null) {
        const [exact, found] = await Promise.all([
            searchByNumber(num.value),
            num.formatted ? Promise.resolve(null) : searchNames(q, {limit: SUGGEST_LIMIT, offset: 0}),
        ])
        const groups: SuggestGroup[] = []
        if (exact.blocks[0]) {
            groups.push({key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [blockItem(exact.blocks[0])]})
        }
        if (found) {
            groups.push(
                ...(await nameGroups(
                    q,
                    found,
                    chain,
                    false,
                    {
                        referendum: exact.referendums[0],
                        bounty: exact.bounties[0],
                        track: exact.tracks[0],
                        runtimeVersion: exact.runtimeVersions[0],
                        session: exact.sessions[0],
                        registrar: exact.registrars[0],
                        spends: exact.spends,
                    },
                    false
                ))
            )
        } else {
            if (exact.referendums[0]) groups.push({key: 'referenda', label: 'Referenda', total: 1, moreHref: null, items: [referendumItem(exact.referendums[0], '')]})
            if (exact.bounties[0]) groups.push({key: 'bounties', label: 'Bounties', total: 1, moreHref: null, items: [bountyItem(exact.bounties[0], '')]})
        }
        return finish(groups, num.formatted ? '' : q, null)
    }

    const shortcut = parseSearchShortcut(q)
    if (shortcut) {
        switch (shortcut.kind) {
            case 'block': {
                const hit = await searchBlockByHeight(shortcut.height)
                return finish(hit ? [{key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [blockItem(hit)]}] : [], '', null)
            }
            case 'extrinsic': {
                const hit = await searchExtrinsicAt(shortcut.height, shortcut.index)
                return finish(
                    hit
                        ? [{key: 'extrinsics', label: 'Extrinsics', total: 1, moreHref: null, items: [extrinsicItem(hit, `/extrinsic/${shortcut.height}-${shortcut.index}`)]}]
                        : [],
                    '',
                    null
                )
            }
            case 'event': {
                const hit = await searchEventAt(shortcut.height, shortcut.index)
                return finish(hit ? [{key: 'events', label: 'Events', total: 1, moreHref: null, items: [eventItem(hit)]}] : [], '', null)
            }
            case 'referendum': {
                const [refHit, blkHit] = await Promise.all([
                    searchReferendumByIndex(shortcut.index),
                    shortcut.hashOnly ? searchBlockByHeight(shortcut.index) : Promise.resolve(null),
                ])
                const groups: SuggestGroup[] = []
                if (refHit) groups.push({key: 'referenda', label: 'Referenda', total: 1, moreHref: null, items: [referendumItem(refHit, '')]})
                if (blkHit) groups.push({key: 'blocks', label: 'Blocks', total: 1, moreHref: null, items: [blockItem(blkHit)]})
                return finish(groups, '', null)
            }
            case 'bounty': {
                const hit = await searchBountyByIndex(shortcut.index)
                return finish(hit ? [{key: 'bounties', label: 'Bounties', total: 1, moreHref: null, items: [bountyItem(hit, '')]}] : [], '', null)
            }
            case 'childBounty': {
                const hit = await searchChildBountyById(shortcut.parent, shortcut.child)
                return finish(hit ? [{key: 'bounties', label: 'Child Bounties', total: 1, moreHref: null, items: [childBountyItem(hit, '')]}] : [], '', null)
            }
            case 'track': {
                const hit = await searchTrackByIndex(shortcut.index)
                return finish(hit ? [{key: 'tracks', label: 'Tracks', total: 1, moreHref: null, items: [trackItem(hit)]}] : [], '', null)
            }
            case 'runtime': {
                const hit = await searchRuntimeBySpec(shortcut.specVersion)
                return finish(hit ? [{key: 'runtime', label: 'Runtime', total: 1, moreHref: null, items: [runtimeVersionItem(hit)]}] : [], '', null)
            }
            case 'session': {
                const hit = await searchSessionByIndex(shortcut.index)
                return finish(hit ? [{key: 'sessions', label: 'Sessions', total: 1, moreHref: null, items: [sessionItem(hit)]}] : [], '', null)
            }
            case 'registrar': {
                const hit = await searchRegistrarByIndex(shortcut.index)
                return finish(hit ? [{key: 'registrars', label: 'Registrars', total: 1, moreHref: null, items: [registrarItem(hit, chain.ss58)]}] : [], '', null)
            }
            case 'spend': {
                const hits = await searchSpendsByIndex(shortcut.index, shortcut.family)
                return finish(hits.length > 0 ? [{key: 'spends', label: 'Treasury Spends', total: hits.length, moreHref: null, items: hits.map(spendItem)}] : [], '', null)
            }
        }
    }

    const h160 = normalizeH160(q)
    if (h160) return finish(await suggestH160(h160, chain), '', null)

    const h256 = normalizeH256(q)
    if (h256) {
        const {groups, allHref} = await suggestHash(h256, chain)
        return finish(groups, '', allHref)
    }

    const ss58Hex = ss58TryDecode(q)
    if (ss58Hex) {
        const acc = await searchAccountById(ss58Hex)
        const groups: SuggestGroup[] = [{key: 'accounts', label: 'Accounts', total: 1, moreHref: null, items: [accountItem(ss58Hex, acc, chain.ss58)]}]
        if (acc?.evmAddress) {
            groups.push({
                key: 'evmAddresses',
                label: 'Mapped EVM Address',
                total: 1,
                moreHref: null,
                items: [{kind: 'evmAddress', id: `evm:${acc.evmAddress}`, href: `/address/${acc.evmAddress}`, address: acc.evmAddress, isContract: false}],
            })
        }
        return finish(groups, '', null)
    }

    const selector = parseSelector(q)
    if (selector) {
        const {groups, allHref} = await suggestHexPrefix(selector, q, chain, selector)
        return finish(groups, '', allHref)
    }

    const prefix = parseHexPrefix(q)
    if (prefix) {
        const {groups, allHref} = await suggestHexPrefix(prefix, q, chain)
        return finish(groups, '', allHref)
    }

    if (isRawHexPayload(q)) {
        return finish(
            [
                {
                    key: 'tools',
                    label: 'Tools',
                    total: 1,
                    moreHref: null,
                    items: [{kind: 'decodeTool', id: `dec:${q}`, href: `/tools?${new URLSearchParams({tab: 'decode', hex: q})}`, hex: q}],
                },
            ],
            '',
            null
        )
    }

    const found = await searchNames(q, {limit: SUGGEST_LIMIT, offset: 0})
    const groups = await nameGroups(q, found, chain, true)
    return finish(groups, q, `/search?q=${encodeURIComponent(q)}`)
}

export async function GET(request: Request) {
    const q = (new URL(request.url).searchParams.get('q') ?? '').trim()
    if (!q || (q.length > MAX_QUERY_LEN && !(q.length <= MAX_RAW_HEX_LEN && isRawHexPayload(q)))) {
        return Response.json(
            {query: q, highlight: '', groups: [], total: 0, allHref: null, decimals: 0, symbol: ''} satisfies SearchSuggestResponse,
            {headers: {'cache-control': 'no-store'}}
        )
    }
    if (q.length > MAX_QUERY_LEN) {
        return Response.json(
            {
                query: q,
                highlight: '',
                total: 1,
                allHref: null,
                decimals: 0,
                symbol: '',
                groups: [
                    {
                        key: 'tools',
                        label: 'Tools',
                        total: 1,
                        moreHref: null,
                        items: [{kind: 'decodeTool', id: `dec:${q}`, href: `/tools?${new URLSearchParams({tab: 'decode', hex: q})}`, hex: q}],
                    },
                ],
            } satisfies SearchSuggestResponse,
            {headers: {'cache-control': 'no-store'}}
        )
    }
    const [chain] = await Promise.all([chainProps(), loadRuntimes().catch(() => undefined)])
    const body = await resolveSuggestions(q, chain)
    return Response.json(body, {headers: {'cache-control': 'no-store'}})
}
