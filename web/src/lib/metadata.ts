import type {Metadata} from 'next'
import {shortAddr} from '@/components/AddressText'
import type {ChainProps} from '@/lib/chain'
import {CONFIG, datedOrGenesis, tokenProfile, wellKnownAccount} from '@/lib/config'
import {pairLabel, resolveEvmLabel} from '@/lib/evmLabels'
import {camelLabel, extrinsicPath, fmtApprox, fmtCount, fmtDateTime, fmtInt, shortHash, trackLabel} from '@/lib/format'
import type {
    AccountMetaRow,
    BlockMetaRow,
    BountyMetaRow,
    EventMetaRow,
    EvmAddressMetaData,
    EvmTxMetaRow,
    ExtrinsicMetaRow,
    MultisigOpMetaRow,
    NftCollectionMetaRow,
    NftItemMetaData,
    ReferendumMetaRow,
    TokenMetaRow,
} from '@/lib/gql'
import {identityLabel, splitBio, type IdentityRef} from '@/lib/identity'
import {MULTISIG_STATE_LABEL, multisigStateOf} from '@/lib/multisig'
import {shortTokenId} from '@/lib/nft'
import {PHASE_LABEL, phaseOf} from '@/lib/referendum'
import {ss58Encode} from '@/lib/ss58'

const TITLE_MAX = 80
const DESC_MAX = 160

export interface AtomAlternate {
    url: string
    title: string
}

export function siteUrl(): string {
    return (process.env.SITE_URL?.trim() || 'https://explorer.numen-network.org').replace(/\/+$/, '')
}

export function atomAlternates(feeds: AtomAlternate[]): Pick<Metadata, 'alternates'> {
    return {
        alternates: {
            types: {'application/atom+xml': feeds},
        },
    }
}

// omitting description lets Next.js inherit the root layout description instead of clearing it to null
export function pageMeta(title: string, description?: string | null): Metadata {
    const clean = description?.trim()
    return clean ? {title, description: clean} : {title}
}

export function truncateText(text: string, max: number): string {
    const clean = text.replace(/\s+/g, ' ').trim()
    const chars = Array.from(clean)
    if (chars.length <= max) return clean
    const slice = chars.slice(0, max - 1).join('')
    const floor = Math.floor(max * 0.6)
    const space = slice.lastIndexOf(' ')
    const cut = space >= floor ? slice.slice(0, space) : slice
    return `${cut.replace(/[,;:\s·-]+$/, '')}…`
}

export function stripMarkdown(md: string): string {
    const stripped = md
        .replace(/\r\n?/g, '\n')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/^[ \t]*\[[^\]]+\]:[ \t]*\S+.*$/gm, '')
        .replace(/^[ \t]*(?:[-*_][ \t]*){3,}$/gm, '\n')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
        .replace(/^[ \t]*(?:>[ \t]*)+/gm, '')
        .replace(/^[ \t]*(?:[-*+]|\d+\.)[ \t]+/gm, '')
        .replace(/`([^`]*)`/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/(^|\s)\*([^*\n]+)\*(?=$|\s|[.,!?;:])/g, '$1$2')
        .replace(/(^|\s)_([^_\n]+)_(?=$|\s|[.,!?;:])/g, '$1$2')
        .replace(/\|/g, ' ')

    const blocks = stripped
        .split(/\n[ \t]*\n+/)
        .map(b => b.replace(/\s+/g, ' ').trim())
        .filter(Boolean)

    let out = ''
    for (const block of blocks) {
        if (!out) {
            out = block
        } else {
            out += /[.!?:;。！？…]$/.test(out) ? ` ${block}` : `. ${block}`
        }
    }
    return out
}

const joinParts = (...parts: (string | null | undefined | false)[]) => parts.filter((p): p is string => Boolean(p)).join(' · ')

const utcStamp = (iso: string | null) => (iso ? `${fmtDateTime(iso, true)} UTC` : null)

const actorLabel = (acc: (IdentityRef & {id: string}) | null, ss58: number) =>
    acc ? (identityLabel(acc) ?? shortAddr(ss58Encode(acc.id, ss58))) : null

const namedOrAddress = (name: string | null, symbol: string | null, addr: string, fallbackKind: string) => {
    const n = name?.trim() || null
    const s = symbol?.trim() || null
    if (n && s && n !== s) return `${truncateText(n, TITLE_MAX - s.length - 3)} (${s})`
    if (n || s) return `${truncateText((n ?? s)!, TITLE_MAX - 14)} (${shortHash(addr)})`
    return `${fallbackKind} ${shortHash(addr)}`
}

export function formatReferendumMeta(r: ReferendumMetaRow, chain: Pick<ChainProps, 'decimals' | 'symbol'>): Metadata {
    const rawTitle = r.title?.trim()
    const call = r.proposalPallet && r.proposalMethod ? `${r.proposalPallet}.${r.proposalMethod}` : null
    const title = rawTitle
        ? `Referendum #${r.index}: ${truncateText(rawTitle, TITLE_MAX)}`
        : call
          ? `Referendum #${r.index}: ${call}`
          : `Referendum #${r.index}`

    const head = joinParts(
        PHASE_LABEL[phaseOf(r)],
        trackLabel(r.track.name),
        r.proposalAmount ? fmtApprox(r.proposalAmount, chain.decimals, chain.symbol) : null
    )
    const body = r.description ? stripMarkdown(r.description) : ''
    const desc = body
        ? truncateText(joinParts(head, body), DESC_MAX)
        : joinParts(head, call)
    return {
        ...pageMeta(title, desc),
        ...atomAlternates([
            {url: `/referendum/${r.index}/atom.xml`, title: `Referendum #${r.index}`},
            {url: `/governance/track/${r.track.id}/atom.xml`, title: `Governance · ${trackLabel(r.track.name)}`},
            {url: '/governance/atom.xml', title: 'Governance'},
        ]),
    }
}

export function formatBountyMeta(b: BountyMetaRow, chain: Pick<ChainProps, 'decimals' | 'symbol'>): Metadata {
    const raw = b.description?.trim() ?? ''
    const title = raw ? `Bounty #${b.index}: ${truncateText(raw, TITLE_MAX)}` : `Bounty #${b.index}`
    const head = joinParts(camelLabel(b.status), fmtApprox(b.value, chain.decimals, chain.symbol))
    const desc = raw.length > TITLE_MAX ? truncateText(joinParts(head, raw), DESC_MAX) : head
    return {
        ...pageMeta(title, desc),
        ...atomAlternates([{url: '/treasury/atom.xml', title: 'Treasury & Bounties'}]),
    }
}

export function formatAccountMeta(
    hex: string,
    addr: string,
    account: AccountMetaRow | null,
    chain: Pick<ChainProps, 'decimals' | 'symbol' | 'evmChainId' | 'treasuryAccount'>
): Metadata {
    const short = shortAddr(addr)
    const name =
        identityLabel(account ?? undefined) ??
        wellKnownAccount(hex, chain.evmChainId)?.label ??
        (hex === chain.treasuryAccount ? CONFIG.wellKnown.treasury.label : undefined)
    const title = name ? `${truncateText(name, TITLE_MAX - 14)} (${short})` : `Account ${short}`
    const feeds = atomAlternates([{url: `/account/${addr}/atom.xml`, title}])
    if (!account) return {...pageMeta(title, `Not activated · ${addr}`), ...feeds}

    const bio = splitBio(account.identityJson).short.trim()
    const stats = joinParts(
        `Balance ${fmtApprox(account.balance, chain.decimals, chain.symbol)}`,
        account.minedBlocks > 0 ? `${fmtCount(account.minedBlocks, 'block')} mined` : null
    )
    const tail = bio ? truncateText(bio, Math.max(40, DESC_MAX - stats.length - 3)) : addr
    return {...pageMeta(title, joinParts(stats, tail)), ...feeds}
}

export function formatEvmAddressMeta(
    address: string,
    data: EvmAddressMetaData,
    revive: boolean,
    chain: Pick<ChainProps, 'decimals' | 'symbol' | 'evmChainId' | 'nativeErc20'>,
    precompiles: Record<string, string>
): Metadata {
    const known = wellKnownAccount(address, chain.evmChainId)
    const profile = data.asToken || data.asNft ? tokenProfile(address, chain.evmChainId) : null
    const isContract = Boolean(data.evmAddress?.isContract || data.contract || data.asToken || data.asNft)
    const tokenLabel = data.asToken ? (pairLabel(data.asToken) ?? data.asToken.symbol ?? data.asToken.name) : null
    const nftLabel = data.asNft ? (data.asNft.name ?? data.asNft.symbol) : null
    const resolved = !known && !data.asToken && !data.asNft
        ? resolveEvmLabel(address, {evmChainId: chain.evmChainId, nativeErc20: chain.nativeErc20, symbol: chain.symbol, precompiles})
        : null
    const label = known?.label ?? tokenLabel ?? nftLabel ?? (resolved && resolved.kind !== 'wellKnown' ? resolved.text : null)

    const short = shortHash(address)
    const title = label ? `${truncateText(label, TITLE_MAX - 14)} (${short})` : isContract ? `Contract ${short}` : `EVM ${short}`

    const mapped = revive ? (data.mapped[0] ?? data.fallback) : data.fallback
    const activity =
        data.contract && data.contract.calls > 0
            ? fmtCount(data.contract.calls, 'call')
            : data.evmAddress && data.evmAddress.txCount > 0
              ? fmtCount(data.evmAddress.txCount, 'transaction')
              : null
    const summary = known?.description ?? profile?.description ?? null
    const head = joinParts(
        isContract ? 'Contract' : 'EVM address',
        mapped ? `Balance ${fmtApprox(mapped.balance, chain.decimals, chain.symbol)}` : null,
        activity
    )
    const desc = summary ? truncateText(joinParts(head, summary), DESC_MAX) : joinParts(head, address)
    return pageMeta(title, desc)
}

export function formatBlockMeta(block: BlockMetaRow, chain: Pick<ChainProps, 'ss58' | 'evmChainId'>): Metadata {
    const title = `Block #${fmtInt(block.height)}`
    const author = actorLabel(block.author, chain.ss58)
    const ts = datedOrGenesis(block.timestamp, block.height, chain.evmChainId)
    const desc = joinParts(
        block.finalized ? 'Finalized' : 'Confirming',
        fmtCount(block.extrinsicCount, 'extrinsic'),
        fmtCount(block.eventCount, 'event'),
        author ? `by ${author}` : null,
        utcStamp(ts)
    )
    return pageMeta(title, desc)
}

export function formatExtrinsicMeta(x: ExtrinsicMetaRow, chain: Pick<ChainProps, 'decimals' | 'symbol' | 'ss58'>): Metadata {
    const title = `Extrinsic ${x.block.height}-${x.indexInBlock}: ${x.pallet}.${x.method}`
    const signer = actorLabel(x.signer, chain.ss58)
    const fee = x.fee != null ? fmtApprox(BigInt(x.fee) + BigInt(x.tip ?? '0'), chain.decimals, chain.symbol) : null
    const desc = joinParts(
        x.success ? 'Success' : 'Failed',
        signer ? `by ${signer}` : null,
        `Block #${fmtInt(x.block.height)}`,
        fee ? `Fee ${fee}` : null,
        utcStamp(x.block.timestamp)
    )
    return pageMeta(title, desc)
}

export function formatEventMeta(ev: EventMetaRow): Metadata {
    const title = `Event ${ev.block.height}-${ev.indexInBlock}: ${ev.pallet}.${ev.method}`
    const desc = joinParts(
        `Block #${fmtInt(ev.block.height)}`,
        ev.extrinsic ? `Extrinsic ${extrinsicPath(ev.extrinsic.id)}` : ev.phase,
        utcStamp(ev.block.timestamp)
    )
    return pageMeta(title, desc)
}

export function formatEvmTxMeta(tx: EvmTxMetaRow, chain: Pick<ChainProps, 'decimals' | 'symbol'>): Metadata {
    const title = `EVM Tx ${shortHash(tx.id)}`
    const route = tx.to
        ? `${shortHash(tx.from)} → ${shortHash(tx.to)}`
        : tx.contractAddress
          ? `${shortHash(tx.from)} deployed ${shortHash(tx.contractAddress)}`
          : `${shortHash(tx.from)} contract creation`
    const value = BigInt(tx.value) > 0n ? fmtApprox(tx.value, chain.decimals, chain.symbol) : null
    const desc = joinParts(
        tx.success ? 'Success' : 'Failed',
        route,
        value,
        `Block #${fmtInt(tx.block.height)}`,
        utcStamp(tx.timestamp)
    )
    return pageMeta(title, desc)
}

export function formatTokenMeta(token: TokenMetaRow, chain: Pick<ChainProps, 'evmChainId'>): Metadata {
    const pair = pairLabel(token)
    const title = pair
        ? token.symbol?.trim()
            ? `${pair} (${token.symbol.trim()})`
            : `${pair} (${shortHash(token.id)})`
        : namedOrAddress(token.name, token.symbol, token.id, 'Token')
    const supply = token.totalSupply != null ? `Supply ${fmtApprox(token.totalSupply, token.decimals ?? 0, token.symbol ?? undefined)}` : null
    const profile = tokenProfile(token.id, chain.evmChainId)
    const head = joinParts(
        pair ? 'LP Token' : 'ERC20 Token',
        supply,
        fmtCount(token.holderCount, 'holder'),
        fmtCount(token.transferCount, 'transfer')
    )
    const desc = profile?.description ? truncateText(joinParts(head, profile.description), DESC_MAX) : head
    return pageMeta(title, desc)
}

export function formatNftCollectionMeta(col: NftCollectionMetaRow, chain: Pick<ChainProps, 'evmChainId'>): Metadata {
    const title = namedOrAddress(col.name, col.symbol, col.id, 'NFT')
    const profile = tokenProfile(col.id, chain.evmChainId)
    const head = joinParts(
        `${col.standard} Collection`,
        fmtCount(col.tokenCount, 'token ID'),
        fmtCount(col.holderCount, 'holder'),
        fmtCount(col.transferCount, 'transfer')
    )
    const desc = profile?.description ? truncateText(joinParts(head, profile.description), DESC_MAX) : head
    return pageMeta(title, desc)
}

export function formatNftItemMeta(data: NftItemMetaData): Metadata | null {
    const col = data.nftCollectionById
    const item = data.nftTokenById
    if (!col || !item) return null
    const label = col.name?.trim() || col.symbol?.trim() || shortHash(col.id)
    const shortId = shortTokenId(item.tokenId)
    const title = `${truncateText(label, TITLE_MAX - shortId.length - 2)} #${shortId}`
    const ownership =
        col.standard === 'ERC721'
            ? item.owner
                ? `Holder ${shortHash(item.owner)}`
                : null
            : joinParts(
                  fmtCount(item.holderCount, 'holder'),
                  item.totalSupply != null ? `Supply ${fmtInt(item.totalSupply)}` : null
              )
    const desc = joinParts(col.standard, ownership, fmtCount(item.transferCount, 'transfer'))
    return pageMeta(title, desc)
}

export function formatMultisigMeta(op: MultisigOpMetaRow, chain: Pick<ChainProps, 'ss58'>): Metadata {
    const call = op.call ? `${op.call.pallet}.${op.call.method}` : null
    const title = call ? `Multisig ${call} (${shortHash(op.callHash)})` : `Multisig ${shortHash(op.callHash)}`
    const multisig = actorLabel(op.multisig, chain.ss58)
    const desc = joinParts(
        MULTISIG_STATE_LABEL[multisigStateOf(op)],
        `${fmtInt(op.approvals.length)}/${fmtInt(op.threshold)} approvals`,
        multisig,
        `Block #${fmtInt(op.createdBlock)}`
    )
    return pageMeta(title, desc)
}
