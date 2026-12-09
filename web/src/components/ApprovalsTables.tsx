'use client'

import Link from '@/components/Link'
import {useMemo} from 'react'
import {columnsFor, DataTable} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import {BlockLink, EvmAddrLink, EvmTxLink, ExtrinsicLink} from '@/components/links'
import NftTokenId from '@/components/NftTokenId'
import PairBadge from '@/components/PairBadge'
import {TimeCell, TimeModeButton, TimeZoneToggle} from '@/components/TimeCell'
import {Tip} from '@/components/Tip'
import TokenIcon from '@/components/TokenIcon'
import {Badge} from '@/components/ui/badge'
import {approvalAmountTip, approvalsHref, isUnlimitedApproval, type ApprovalAsset} from '@/lib/approvals'
import {pairLabel, ZERO_ADDRESS} from '@/lib/evmLabels'
import {fmtBalance, fmtCount, fmtInt, shortHash} from '@/lib/format'
import type {TokenApprovalEventRow, TokenApprovalRow} from '@/lib/gql'

const EMPTY_APPROVALS = 'No approval information found.'
const EMPTY_FILTERED = 'No approval records match this filter.'

function ApprovalTokenCell({token, asset}: {token: string; asset: ApprovalAsset | undefined}) {
    if (!asset) return <EvmAddrLink addr={token} contract />
    switch (asset.kind) {
        case 'native':
            return (
                <span className="inline-flex items-center gap-1.5">
                    <Tip text={asset.address}>
                        <Link href={`/address/${asset.address}`} className="font-medium text-primary hover:underline">
                            <TokenIcon addr={asset.address} />
                            {asset.symbol}
                        </Link>
                    </Tip>
                    <Badge variant="idle" className="font-normal">
                        Native
                    </Badge>
                </span>
            )
        case 'token': {
            const {token: t} = asset
            const label = t.name ?? t.symbol ?? shortHash(t.id)
            const showSymbol = t.name != null && t.symbol != null && t.symbol !== t.name
            const fullLabel = showSymbol ? `${t.name} (${t.symbol})` : label
            const link = (
                <Link href={`/token/${t.id}`} className="inline-flex max-w-56 items-center font-medium text-primary hover:underline">
                    <TokenIcon addr={t.id} />
                    <span className="truncate">{label}</span>
                    {showSymbol && <span className="ml-1 shrink-0 text-xs font-normal text-muted-foreground">({t.symbol})</span>}
                </Link>
            )
            const wrapped = fullLabel.length > 26 ? <Tip text={fullLabel}>{link}</Tip> : link
            if (!pairLabel(t)) return wrapped
            return (
                <div className="flex flex-col items-start gap-0.5">
                    {wrapped}
                    <PairBadge token={t} />
                </div>
            )
        }
        case 'nft': {
            const {nft} = asset
            const label = nft.name ?? nft.symbol ?? shortHash(nft.id)
            const link = (
                <Link href={`/nft/${nft.id}`} className="inline-flex max-w-44 items-center font-medium text-primary hover:underline">
                    <TokenIcon addr={nft.id} />
                    <span className="truncate">{label}</span>
                </Link>
            )
            return (
                <span className="inline-flex items-center gap-1.5">
                    {label.length > 22 ? <Tip text={label}>{link}</Tip> : link}
                    <Badge variant="idle" className="font-normal">
                        {nft.standard}
                    </Badge>
                </span>
            )
        }
    }
}

function ApprovalAmountCell({
    kind,
    token,
    spender,
    tokenId,
    amount,
    approvedForAll,
    asset,
}: {
    kind: string
    token: string
    spender: string
    tokenId: string | null
    amount: string | null
    approvedForAll: boolean | null
    asset: ApprovalAsset | undefined
}) {
    if (kind === 'ERC20') {
        let decimals: number | null = null
        let symbol: string | null = null
        if (asset) {
            switch (asset.kind) {
                case 'native':
                    decimals = asset.decimals
                    symbol = asset.symbol
                    break
                case 'token':
                    decimals = asset.token.decimals
                    symbol = asset.token.symbol
                    break
                case 'nft':
                    break
            }
        }
        if (amount == null) return NONE
        const value = BigInt(amount)
        if (value === 0n) {
            return (
                <span className="inline-flex items-center justify-end gap-2">
                    <span className="text-muted-foreground">0</span>
                    <Badge variant="idle" className="font-sans font-normal">
                        Cancelled
                    </Badge>
                </span>
            )
        }
        if (isUnlimitedApproval(value)) {
            return (
                <Tip text={approvalAmountTip(amount, decimals, symbol)}>
                    <Badge variant="warn" className="font-sans font-medium">
                        Unlimited
                    </Badge>
                </Tip>
            )
        }
        if (decimals != null) return <span>{fmtBalance(amount, decimals, symbol ?? undefined)}</span>
        return (
            <Tip text="Raw base units (token decimals unknown)">
                <span>{fmtInt(amount)}</span>
            </Tip>
        )
    }

    if (kind === 'ERC721') {
        if (tokenId == null) return NONE
        const nftHref = asset?.kind === 'nft' ? `/nft/${token}/${tokenId}` : undefined
        if (spender === ZERO_ADDRESS) {
            return (
                <span className="inline-flex items-center justify-end gap-2">
                    <NftTokenId
                        tokenId={tokenId}
                        href={nftHref}
                        className={nftHref ? 'font-mono text-muted-foreground hover:text-primary hover:underline' : 'font-mono text-muted-foreground'}
                    />
                    <Badge variant="idle" className="font-sans font-normal">
                        Cancelled
                    </Badge>
                </span>
            )
        }
        return <NftTokenId tokenId={tokenId} href={nftHref} />
    }

    if (kind === 'ApprovalForAll') {
        if (approvedForAll === false) {
            return (
                <span className="inline-flex items-center justify-end gap-2">
                    <span className="text-muted-foreground">All</span>
                    <Badge variant="idle" className="font-sans font-normal">
                        Cancelled
                    </Badge>
                </span>
            )
        }
        if (approvedForAll === true) {
            return (
                <Badge variant="warn" className="font-sans font-medium">
                    All
                </Badge>
            )
        }
    }

    return NONE
}

const approvalCol = columnsFor<TokenApprovalRow>()

export function ApprovalsTable({rows, assets, basePath}: {rows: TokenApprovalRow[]; assets: Record<string, ApprovalAsset>; basePath: string}) {
    const columns = useMemo(
        () =>
            approvalCol.columns([
                approvalCol.display({
                    id: 'token',
                    header: 'Token',
                    cell: ({row}) => <ApprovalTokenCell token={row.original.token} asset={assets[row.original.token.toLowerCase()]} />,
                }),
                approvalCol.display({
                    id: 'spender',
                    header: 'Spender',
                    cell: ({row}) => <EvmAddrLink addr={row.original.spender} />,
                }),
                approvalCol.display({
                    id: 'amount',
                    header: 'Approved Amount',
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => {
                        const r = row.original
                        return (
                            <ApprovalAmountCell
                                kind={r.kind}
                                token={r.token}
                                spender={r.spender}
                                tokenId={r.tokenId}
                                amount={r.amount}
                                approvedForAll={r.approvedForAll}
                                asset={assets[r.token.toLowerCase()]}
                            />
                        )
                    },
                }),
                approvalCol.display({
                    id: 'lastAction',
                    header: () => (
                        <span className="inline-flex items-center gap-1.5">
                            <span>Last Action at</span>
                            <TimeZoneToggle />
                        </span>
                    ),
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.lastTimestamp} />,
                }),
                approvalCol.display({
                    id: 'history',
                    header: 'History',
                    meta: {align: 'right'},
                    cell: ({row}) => {
                        const r = row.original
                        return (
                            <Link href={approvalsHref(basePath, {view: 'history', token: r.token, spender: r.spender})} className="text-primary hover:underline">
                                {fmtCount(r.eventCount, 'record')}
                            </Link>
                        )
                    },
                }),
            ]),
        [assets, basePath]
    )

    return <DataTable columns={columns} rows={rows} empty={EMPTY_APPROVALS} emptyClassName="py-6" getRowId={r => r.id} />
}

const historyCol = columnsFor<TokenApprovalEventRow>()

export function ApprovalHistoryTable({
    rows,
    assets,
    filtered,
}: {
    rows: TokenApprovalEventRow[]
    assets: Record<string, ApprovalAsset>
    filtered: boolean
}) {
    const columns = useMemo(
        () =>
            historyCol.columns([
                historyCol.display({
                    id: 'tx',
                    header: 'Transaction',
                    cell: ({row}) => {
                        const r = row.original
                        return r.transaction ? <EvmTxLink hash={r.transaction.id} /> : r.extrinsic ? <ExtrinsicLink id={r.extrinsic.id} /> : NONE
                    },
                }),
                historyCol.display({
                    id: 'block',
                    header: 'Block',
                    cell: ({row}) => <BlockLink height={row.original.block.height} />,
                }),
                historyCol.display({
                    id: 'time',
                    header: () => <TimeModeButton />,
                    meta: {cellClassName: 'text-muted-foreground'},
                    cell: ({row}) => <TimeCell iso={row.original.timestamp} />,
                }),
                historyCol.display({
                    id: 'token',
                    header: 'Token',
                    cell: ({row}) => <ApprovalTokenCell token={row.original.token} asset={assets[row.original.token.toLowerCase()]} />,
                }),
                historyCol.display({
                    id: 'spender',
                    header: 'Spender',
                    cell: ({row}) => <EvmAddrLink addr={row.original.spender} />,
                }),
                historyCol.display({
                    id: 'amount',
                    header: 'Approved Amount',
                    meta: {align: 'right', cellClassName: 'font-mono'},
                    cell: ({row}) => {
                        const r = row.original
                        return (
                            <ApprovalAmountCell
                                kind={r.kind}
                                token={r.token}
                                spender={r.spender}
                                tokenId={r.tokenId}
                                amount={r.amount}
                                approvedForAll={r.approvedForAll}
                                asset={assets[r.token.toLowerCase()]}
                            />
                        )
                    },
                }),
            ]),
        [assets]
    )

    return <DataTable columns={columns} rows={rows} empty={filtered ? EMPTY_FILTERED : EMPTY_APPROVALS} emptyClassName="py-6" getRowId={r => r.id} />
}
