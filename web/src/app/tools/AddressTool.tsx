'use client'

import {useEffect, useId, useMemo, useRef, useState} from 'react'
import {AlertCircle, Check, Copy} from 'lucide-react'
import AccountLink from '@/components/AccountLink'
import AddressText, {shortAddr} from '@/components/AddressText'
import {InlineCopy} from '@/components/CopyBtn'
import {columnsFor, DataTable, type Columns} from '@/components/DataTable'
import {NONE} from '@/components/Detail'
import Dropdown from '@/components/Dropdown'
import HashText from '@/components/HashText'
import HelpTip from '@/components/HelpTip'
import {EvmAddrLink} from '@/components/links'
import NumenOnlyBadge from '@/components/NumenOnlyBadge'
import Pager from '@/components/Pager'
import {Tip} from '@/components/Tip'
import {Alert, AlertDescription} from '@/components/ui/alert'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {Textarea} from '@/components/ui/textarea'
import {fmtCount, fmtInt, shortHash} from '@/lib/format'
import type {Paging} from '@/lib/paging'
import {
    BATCH_LIMIT_ERROR,
    collectConvertedColumn,
    convertAddressBatch,
    nonEmptyLines,
    ss58Presets,
    type BatchAddressRow,
    type BatchConvertResult,
    type ConvertedAddressRow,
} from '@/lib/toolsAddress'

const ACCOUNT_ID_TIP = '32-byte AccountId32 hex. Identical to the raw public key for sr25519 and ed25519 keys.'
const FRONTIER_EVM_COL_TIP = 'Under Frontier, EVM (H160) hashes one-way to Account ID via blake2_256("evm:" + H160). An EVM address cannot be derived back from a Substrate account.'
const REVIVE_EVM_COL_TIP = 'Under pallet-revive, native accounts map one-way to a Numen-only 0x address via keccak256. H160 fallback accounts append 12 bytes of 0xee unless mapped on-chain via Revive.map_account.'
const FALLBACK_ACCOUNT_TIP = 'Fallback account (H160 + 0xee×12). If an SS58 account claimed this H160 via Revive.map_account, that mapped account owns it on-chain.'
const ONE_WAY_EVM_TIP = 'Derived one-way from H160 via blake2_256("evm:" + H160). Cannot be reversed back to H160.'
const ONE_WAY_ECDSA_TIP = 'Derived one-way from the 33-byte compressed ECDSA public key via blake2_256.'
const ONE_WAY_EVM_PUBKEY_TIP = 'Derived one-way from the 65-byte uncompressed secp256k1 public key via keccak256.'

const DEFAULT_PAGING: Paging = {page: 1, size: 20, offset: 0}

function inputBadge(row: ConvertedAddressRow): {label: string; variant: 'idle' | 'primary'} {
    switch (row.kind) {
        case 'ss58':
            return {label: `SS58 · ${row.inputPrefix}`, variant: 'idle'}
        case 'accountId':
            return {label: 'Account ID', variant: 'idle'}
        case 'ecdsaPubkey':
            return {label: 'ECDSA Public Key', variant: 'idle'}
        case 'evmPubkey':
            return {label: 'EVM Public Key', variant: 'primary'}
        case 'evm':
            return {label: 'EVM Address', variant: 'primary'}
    }
}

function shortInput(row: BatchAddressRow): string {
    if (!row.ok) return row.input.length > 24 ? `${row.input.slice(0, 20)}…` : row.input
    switch (row.kind) {
        case 'ss58':
            return shortAddr(row.input)
        case 'accountId':
        case 'ecdsaPubkey':
        case 'evmPubkey':
        case 'evm':
            return shortHash(row.input)
    }
}

function CopyColumnBtn({label, text}: {label: string; text: string}) {
    const [copied, setCopied] = useState(false)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
    useEffect(() => () => clearTimeout(timer.current), [])

    if (!text) return null
    const copy = () => {
        navigator.clipboard
            ?.writeText(text)
            .then(() => {
                clearTimeout(timer.current)
                setCopied(true)
                timer.current = setTimeout(() => setCopied(false), 1200)
            })
            .catch(() => {})
    }

    return (
        <Button type="button" variant="outline" size="sm" onClick={copy}>
            {copied ? <Check className="text-good" /> : <Copy />}
            {copied ? 'Copied' : label}
        </Button>
    )
}

const col = columnsFor<BatchAddressRow>()

function buildColumns(chainSs58: number, targetPrefix: number, revive: boolean): Columns<BatchAddressRow> {
    const showExtraPrefix = targetPrefix !== chainSs58
    return [
        col.display({
            id: 'line',
            header: '#',
            meta: {className: 'w-10', cellClassName: 'align-top text-xs text-dim tabular-nums'},
            cell: ({row}) => row.original.line,
        }),
        col.display({
            id: 'input',
            header: 'Input',
            meta: {cellClassName: 'align-top'},
            cell: ({row}) => {
                const r = row.original
                if (!r.ok) {
                    return (
                        <div className="flex flex-col gap-1">
                            <Badge variant="neg">Invalid</Badge>
                            <Tip text={r.input}>
                                <span className="font-mono text-xs text-muted-foreground">{shortInput(r)}</span>
                            </Tip>
                        </div>
                    )
                }
                const badge = inputBadge(r)
                return (
                    <div className="flex flex-col gap-1">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        <Tip text={r.input}>
                            <span className="font-mono text-xs text-muted-foreground">{shortInput(r)}</span>
                        </Tip>
                    </div>
                )
            },
        }),
        col.display({
            id: 'numen',
            header: 'Numen Address (SS58)',
            meta: {cellClassName: 'align-top'},
            cell: ({row}) => {
                const r = row.original
                if (!r.ok) return <span className="text-xs text-destructive">{r.error}</span>
                return <AccountLink full plain addr={r.numenAddress} />
            },
        }),
        ...(showExtraPrefix
            ? [
                  col.display({
                      id: 'targetSs58',
                      header: `SS58 (${targetPrefix})`,
                      meta: {cellClassName: 'align-top'},
                      cell: ({row}) => {
                          const r = row.original
                          if (!r.ok) return NONE
                          return (
                              <span className="group/addr">
                                  <Tip text={r.targetAddress}>
                                      <span className="font-mono">
                                          <AddressText full addr={r.targetAddress} />
                                      </span>
                                  </Tip>
                                  <InlineCopy text={r.targetAddress} inline />
                              </span>
                          )
                      },
                  }),
              ]
            : []),
        col.display({
            id: 'accountId',
            header: () => (
                <span className="inline-flex items-center">
                    Account ID / Public Key
                    <HelpTip text={ACCOUNT_ID_TIP} />
                </span>
            ),
            meta: {cellClassName: 'align-top'},
            cell: ({row}) => {
                const r = row.original
                if (!r.ok) return NONE
                return (
                    <div className="flex flex-col gap-1">
                        <span className="group/addr">
                            <Tip text={r.accountId}>
                                <span className="font-mono">
                                    <HashText full hash={r.accountId} />
                                </span>
                            </Tip>
                            <InlineCopy text={r.accountId} inline />
                        </span>
                        {r.accountIdNote === 'oneWayEvm' && (
                            <span className="inline-flex items-center text-muted-foreground">
                                <Badge variant="warn">One-way</Badge>
                                <HelpTip text={ONE_WAY_EVM_TIP} />
                            </span>
                        )}
                        {r.accountIdNote === 'oneWayEcdsa' && (
                            <span className="inline-flex items-center text-muted-foreground">
                                <Badge variant="warn">One-way</Badge>
                                <HelpTip text={ONE_WAY_ECDSA_TIP} />
                            </span>
                        )}
                        {r.accountIdNote === 'fallback' && (
                            <span className="inline-flex items-center text-muted-foreground">
                                <Badge variant="idle">Fallback</Badge>
                                <HelpTip text={FALLBACK_ACCOUNT_TIP} />
                            </span>
                        )}
                    </div>
                )
            },
        }),
        col.display({
            id: 'evm',
            header: () => (
                <span className="inline-flex items-center">
                    EVM Address (H160)
                    <HelpTip text={revive ? REVIVE_EVM_COL_TIP : FRONTIER_EVM_COL_TIP} />
                </span>
            ),
            meta: {cellClassName: 'align-top'},
            cell: ({row}) => {
                const r = row.original
                if (!r.ok) return NONE
                if (!r.evmAddress) {
                    return (
                        <span className="inline-flex items-center text-muted-foreground">
                            {NONE}
                            <HelpTip text={FRONTIER_EVM_COL_TIP} />
                        </span>
                    )
                }
                return (
                    <div className="flex flex-col gap-1">
                        <EvmAddrLink full plain addr={r.evmAddress} />
                        {r.evmNote === 'numenOnly' && <NumenOnlyBadge />}
                        {r.evmNote === 'oneWayEvmPubkey' && (
                            <span className="inline-flex items-center text-muted-foreground">
                                <Badge variant="warn">One-way</Badge>
                                <HelpTip text={ONE_WAY_EVM_PUBKEY_TIP} />
                            </span>
                        )}
                    </div>
                )
            },
        }),
    ]
}

export default function AddressTool({chainSs58, revive, initialInput = ''}: {chainSs58: number; revive: boolean; initialInput?: string}) {
    const inputId = useId()
    const presets = useMemo(() => ss58Presets(chainSs58), [chainSs58])
    const [targetPrefix, setTargetPrefix] = useState(chainSs58)
    const [text, setText] = useState(initialInput)
    const [submittedText, setSubmittedText] = useState(initialInput)
    const [result, setResult] = useState<BatchConvertResult | null>(() =>
        initialInput.trim() ? convertAddressBatch(initialInput, chainSs58, chainSs58, revive) : null
    )
    const [pg, setPg] = useState<Paging>(DEFAULT_PAGING)

    const lines = useMemo(() => nonEmptyLines(text), [text])
    const columns = useMemo(() => buildColumns(chainSs58, targetPrefix, revive), [chainSs58, targetPrefix, revive])

    const convert = () => {
        const next = convertAddressBatch(text, chainSs58, targetPrefix, revive)
        setSubmittedText(text)
        setResult(next)
        setPg(DEFAULT_PAGING)
    }

    const changePrefix = (raw: string) => {
        const nextPrefix = Number(raw)
        setTargetPrefix(nextPrefix)
        if (result && submittedText.trim()) {
            setResult(convertAddressBatch(submittedText, chainSs58, nextPrefix, revive))
        }
    }

    const reset = () => {
        setText('')
        setSubmittedText('')
        setResult(null)
        setPg(DEFAULT_PAGING)
    }

    const visibleRows = useMemo(() => (result ? result.rows.slice(pg.offset, pg.offset + pg.size) : []), [result, pg])
    const copyNumen = useMemo(() => (result ? collectConvertedColumn(result.rows, 'numenAddress') : ''), [result])
    const copyTarget = useMemo(() => (result && targetPrefix !== chainSs58 ? collectConvertedColumn(result.rows, 'targetAddress') : ''), [result, targetPrefix, chainSs58])
    const copyAccountId = useMemo(() => (result ? collectConvertedColumn(result.rows, 'accountId') : ''), [result])
    const copyEvm = useMemo(() => (result ? collectConvertedColumn(result.rows, 'evmAddress') : ''), [result])

    return (
        <div className="space-y-4">
            <Card size="flush" className="space-y-4 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold">Address Converter</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">Batch convert SS58 addresses, Account IDs, public keys, and EVM addresses (0x).</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="shrink-0 text-xs text-muted-foreground">SS58 prefix</span>
                        <Dropdown
                            label="SS58 prefix"
                            value={String(targetPrefix)}
                            options={presets.map(p => ({value: String(p.prefix), label: p.label}))}
                            onChange={changePrefix}
                            className="bg-background"
                        />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={inputId} className="sr-only">
                        Addresses or public keys
                    </Label>
                    <Textarea
                        id={inputId}
                        rows={5}
                        spellCheck={false}
                        value={text}
                        onChange={e => setText(e.target.value)}
                        placeholder="Enter one or more SS58 addresses, Account IDs, public keys, or EVM addresses (0x), one per line"
                        className="bg-background font-code text-xs leading-5 placeholder:text-dim"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>{BATCH_LIMIT_ERROR}</span>
                        {lines.length > 0 && <span className="tabular-nums text-dim">{fmtCount(lines.length, 'line')}</span>}
                    </div>
                </div>

                <div role="note" className="rounded-lg border border-border bg-background px-3 py-2 text-xs leading-5 text-muted-foreground">
                    <span className="font-medium text-foreground">One-way mapping</span>{' '}
                    {revive ? (
                        <span>
                            Account ID to EVM (H160) mapping is one-way (keccak256) for native accounts and valid on Numen only. H160 fallback accounts append 12 bytes of 0xee (reversible) unless mapped on-chain via Revive.map_account.
                        </span>
                    ) : (
                        <span>
                            EVM (H160) to Substrate Account ID mapping is one-way (blake2_256(&quot;evm:&quot; + H160)). An EVM address cannot be derived from an SS58 address or Account ID. Compressed ECDSA public keys also hash one-way to Account ID.
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" onClick={convert} disabled={lines.length === 0}>
                        Convert
                    </Button>
                    <Button type="button" variant="outline" onClick={reset} disabled={!text && !result}>
                        Reset
                    </Button>
                </div>

                {result?.error && (
                    <Alert variant="destructive" className="border-destructive/20 bg-destructive-soft">
                        <AlertCircle />
                        <AlertDescription>{result.error}</AlertDescription>
                    </Alert>
                )}
            </Card>

            {result && result.rows.length > 0 && (
                <div>
                    <Card size="flush">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
                            <div className="flex flex-wrap items-center gap-2 text-sm">
                                <span className="font-semibold">Results</span>
                                {result.converted > 0 && <Badge variant="pos">{fmtInt(result.converted)} converted</Badge>}
                                {result.invalid > 0 && <Badge variant="neg">{fmtInt(result.invalid)} invalid</Badge>}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <CopyColumnBtn label="Copy Numen" text={copyNumen} />
                                {targetPrefix !== chainSs58 && <CopyColumnBtn label={`Copy SS58 (${targetPrefix})`} text={copyTarget} />}
                                <CopyColumnBtn label="Copy Account ID" text={copyAccountId} />
                                <CopyColumnBtn label="Copy EVM" text={copyEvm} />
                            </div>
                        </div>
                        <DataTable
                            columns={columns}
                            rows={visibleRows}
                            getRowId={r => String(r.line)}
                            rowClassName={r => (r.ok ? undefined : 'bg-destructive-soft/30')}
                        />
                    </Card>
                    <Pager paging={pg} total={result.rows.length} href="/tools?tab=address" onPageChange={setPg} />
                </div>
            )}
        </div>
    )
}
