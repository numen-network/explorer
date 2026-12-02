'use client'

import {useMemo, useState} from 'react'
import AccountLink from '@/components/AccountLink'
import {CallCell, ResultBadge} from '@/components/calls'
import {columnsFor, DataTable, expander} from '@/components/DataTable'
import {ExtrinsicPreview} from '@/components/ExtrinsicPreview'
import {BlockLink, ExtrinsicLink, ReferendumLink} from '@/components/links'
import {TimeCell, TimeModeButton} from '@/components/TimeCell'
import type {ChainProps} from '@/lib/chain'
import type {ExtrinsicPreviewData} from '@/lib/extrinsicPreview'
import {fmtBalance} from '@/lib/format'
import type {ExtrinsicRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'

const col = columnsFor<ExtrinsicRow>()

export type ExtrinsicsView = 'list' | 'block' | 'account'

// the block page already names the block and the account page the signer,
// so each view drops the column that would only repeat its heading
const VIEW: Record<ExtrinsicsView, string[]> = {
    list: ['expand', 'extrinsic', 'block', 'time', 'call', 'signer', 'result', 'fee', 'tip'],
    block: ['expand', 'extrinsic', 'call', 'signer', 'result', 'fee', 'tip'],
    account: ['expand', 'extrinsic', 'block', 'time', 'call', 'result'],
}

function errorTip(row: ExtrinsicRow) {
    if (!row.errorName && !row.errorDoc) return undefined
    return (
        <>
            {row.errorName && <span className="font-mono font-medium">{row.errorName}</span>}
            {row.errorDoc && <span className="text-background/80">{row.errorDoc}</span>}
        </>
    )
}

export function ExtrinsicsTable({rows, chain, view, empty}: {rows: ExtrinsicRow[]; chain: ChainProps; view: ExtrinsicsView; empty?: string}) {
    const [cache] = useState(() => new Map<string, ExtrinsicPreviewData>())
    const columns = useMemo(() => {
        const all = {
            expand: expander(col, true, 'Click to see additional extrinsic information'),
            extrinsic: col.display({id: 'extrinsic', header: 'Extrinsic', cell: ({row}) => (row.original.call?.referendum != null ? <ReferendumLink index={row.original.call.referendum} /> : <ExtrinsicLink id={row.original.id} />)}),
            block: col.display({id: 'block', header: 'Block', cell: ({row}) => <BlockLink height={row.original.block.height} />}),
            time: col.display({id: 'time', header: () => <TimeModeButton />, meta: {cellClassName: 'text-muted-foreground'}, cell: ({row}) => <TimeCell iso={row.original.block.timestamp} />}),
            call: col.display({id: 'call', header: 'Call', meta: view === 'account' ? {className: 'w-full'} : undefined, cell: ({row}) => <CallCell call={row.original} leaves={row.original.leafCalls} within={row.original.call?.within} referendum={row.original.call?.referendum} />}),
            signer: col.display({
                id: 'signer',
                header: 'Signer', meta: {className: 'w-full'},
                cell: ({row}) => (row.original.signer ? <AccountLink addr={ss58Encode(row.original.signer.id, chain.ss58)} acc={row.original.signer} /> : <span className="text-dim">{row.original.call?.referendum != null ? '—' : 'unsigned'}</span>),
            }),
            result: col.display({
                id: 'result',
                header: 'Result',
                meta: view === 'account' ? {align: 'right'} : undefined,
                cell: ({row}) => <ResultBadge success={row.original.success} tip={errorTip(row.original)} />,
            }),
            fee: col.display({id: 'fee', header: 'Fee', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => (row.original.fee ? fmtBalance(row.original.fee, chain.decimals) : '—')}),
            tip: col.display({id: 'tip', header: 'Tip', meta: {align: 'right', cellClassName: 'font-mono'}, cell: ({row}) => (row.original.tip && row.original.tip !== '0' ? fmtBalance(row.original.tip, chain.decimals) : '—')}),
        }
        return col.columns(VIEW[view].map(k => all[k as keyof typeof all]))
    }, [chain, view])
    return (
        <DataTable
            columns={columns}
            rows={rows}
            empty={empty}
            emptyClassName={view === 'account' ? 'py-5' : undefined}
            getRowId={x => x.call?.id ?? x.id}
            canExpand={x => x.call?.referendum == null}
            expand={x => <ExtrinsicPreview row={x} chain={chain} cache={cache} />}
        />
    )
}
