'use client'

import {useId, useMemo, useRef, useState} from 'react'
import {AlertCircle, Loader2} from 'lucide-react'
import AccountLink from '@/components/AccountLink'
import {CallTree} from '@/components/CallTree'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, JsonBlock} from '@/components/Detail'
import Dropdown from '@/components/Dropdown'
import {EvmAddrLink} from '@/components/links'
import SegmentedControl from '@/components/SegmentedControl'
import {Alert, AlertDescription, AlertTitle} from '@/components/ui/alert'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Label} from '@/components/ui/label'
import {Tabs} from '@/components/ui/tabs'
import {Textarea} from '@/components/ui/textarea'
import type {ChainProps} from '@/lib/chain'
import {fmtBalance, fmtCount, fmtInt} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {
    DECODE_FAILED_ERROR,
    validateDecodeHex,
    type DecodeMode,
    type DecodeResponse,
    type DecodeSuccess,
} from '@/lib/toolsDecode'

const MODE_OPTIONS: [DecodeMode, string][] = [
    ['auto', 'Auto'],
    ['extrinsic', 'Extrinsic'],
    ['call', 'Call data'],
]

function kindBadge(res: DecodeSuccess): string {
    switch (res.kind) {
        case 'signed':
            return `Signed extrinsic · v${res.version}`
        case 'bare':
            return `Bare extrinsic · v${res.version}`
        case 'call':
            return 'Call data'
    }
}

export default function DecodeTool({
    chain,
    specVersions,
    initialHex = '',
    initialResult = null,
}: {
    chain: ChainProps
    specVersions: number[]
    initialHex?: string
    initialResult?: DecodeResponse | null
}) {
    const inputId = useId()
    const [hex, setHex] = useState(initialHex)
    const [mode, setMode] = useState<DecodeMode>('auto')
    const [spec, setSpec] = useState<string>('auto')
    const [loading, setLoading] = useState(false)
    const [result, setResult] = useState<DecodeResponse | null>(initialResult)
    const abortRef = useRef<AbortController | null>(null)

    const validation = useMemo(() => validateDecodeHex(hex), [hex])
    const specOptions = useMemo(
        () => [{value: 'auto', label: 'Auto (latest first)'}, ...specVersions.map(v => ({value: String(v), label: `Spec ${v}`}))],
        [specVersions]
    )

    const decode = async () => {
        if (!validation.ok) return
        abortRef.current?.abort()
        const ac = new AbortController()
        abortRef.current = ac
        setLoading(true)
        try {
            const res = await fetch('/api/tools/decode', {
                method: 'POST',
                headers: {'content-type': 'application/json'},
                body: JSON.stringify({
                    hex: validation.hex,
                    mode,
                    specVersion: spec === 'auto' ? null : Number(spec),
                }),
                signal: ac.signal,
            })
            const data = (await res.json()) as DecodeResponse
            setResult(data)
        } catch (err) {
            if (ac.signal.aborted) return
            setResult({ok: false, error: err instanceof Error ? err.message : DECODE_FAILED_ERROR})
        } finally {
            if (!ac.signal.aborted) setLoading(false)
        }
    }

    const reset = () => {
        abortRef.current?.abort()
        setHex('')
        setLoading(false)
        setResult(null)
    }

    const signerAcc = result?.ok && result.signature?.signer.kind === 'account' ? result.signature.signer.acc : null

    return (
        <div className="space-y-4">
            <Card size="flush" className="space-y-4 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-sm font-semibold">Decode Raw Extrinsic</h2>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Paste a signed raw extrinsic or encoded call data in hex format (characters 0-9, a-f) to decode it against the runtime metadata.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Tabs value={mode} onValueChange={v => setMode(v as DecodeMode)} className="gap-0">
                            <SegmentedControl size="sm" options={MODE_OPTIONS} className="bg-background" />
                        </Tabs>
                        <div className="flex items-center gap-2">
                            <span className="shrink-0 text-xs text-muted-foreground">Runtime</span>
                            <Dropdown label="Runtime" value={spec} options={specOptions} onChange={setSpec} className="bg-background" />
                        </div>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={inputId} className="sr-only">
                        Raw extrinsic or call data hex
                    </Label>
                    <Textarea
                        id={inputId}
                        rows={4}
                        spellCheck={false}
                        value={hex}
                        onChange={e => setHex(e.target.value)}
                        aria-invalid={!validation.ok && !validation.empty ? true : undefined}
                        placeholder="Enter signed extrinsic or call data hex"
                        className="bg-background font-code text-xs leading-5 break-all placeholder:text-dim"
                    />
                    {!validation.ok && !validation.empty && (
                        <p role="alert" className="text-xs text-destructive">
                            {validation.error}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" onClick={decode} disabled={!validation.ok || loading}>
                        {loading && <Loader2 className="animate-spin" />}
                        Decode
                    </Button>
                    <Button type="button" variant="outline" onClick={reset} disabled={!hex && !result}>
                        Reset
                    </Button>
                </div>

                {validation.ok && result && !result.ok && (
                    <Alert variant="destructive" className="border-destructive/20 bg-destructive-soft">
                        <AlertCircle />
                        <AlertTitle>Decode Error</AlertTitle>
                        <AlertDescription>
                            <p>{result.error}</p>
                            {result.detail && <p className="mt-1 font-code text-xs opacity-80">{result.detail}</p>}
                        </AlertDescription>
                    </Alert>
                )}
            </Card>

            {result && result.ok && (
                <>
                    <DetailCard>
                        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                            <span className="text-sm font-semibold">Transaction</span>
                            <Badge variant="primary">{kindBadge(result)}</Badge>
                        </div>
                        <DetailRow label="Runtime">Spec {result.specVersion}</DetailRow>
                        <DetailRow label="Call">
                            {result.pallet}.{result.method}
                        </DetailRow>
                        <DetailRow label="Size">{fmtCount(result.bytes, 'byte')}</DetailRow>
                        {result.extrinsicHash && (
                            <DetailRow label="Extrinsic hash">
                                {result.extrinsicHash}
                                <CopyBtn text={result.extrinsicHash} />
                            </DetailRow>
                        )}
                        <DetailRow label="Call hash">
                            {result.callHash}
                            <CopyBtn text={result.callHash} />
                        </DetailRow>
                        {result.kind !== 'call' && (
                            <DetailRow label="Encoded call data">
                                <span className="font-code text-xs">{result.encodedCall}</span>
                                <span className="ml-1.5 font-sans text-xs text-muted-foreground">({fmtCount(result.encodedCallBytes, 'byte')})</span>
                                {!result.encodedCall.includes('…') && <CopyBtn text={result.encodedCall} />}
                            </DetailRow>
                        )}
                        {result.signature?.nonce != null && <DetailRow label="Nonce">{fmtInt(result.signature.nonce)}</DetailRow>}
                        {result.signature?.mortality && <DetailRow label="Mortality">{result.signature.mortality}</DetailRow>}
                        {result.signature?.tip != null && <DetailRow label="Tip">{fmtBalance(result.signature.tip, chain.decimals, chain.symbol)}</DetailRow>}
                        {result.signature?.metadataHashMode && <DetailRow label="Metadata hash">{result.signature.metadataHashMode}</DetailRow>}
                        {result.signature?.extraExtensions && (
                            <DetailRow label="Signed extensions">
                                <JsonBlock value={result.signature.extraExtensions} />
                            </DetailRow>
                        )}
                    </DetailCard>

                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold">Decoded Input Data</h3>
                        <CallTree calls={result.calls} chain={chain} signer={signerAcc} defaultOpen />
                    </div>

                    {result.signature && (
                        <DetailCard title="Signature">
                            <DetailRow label="Signer">
                                {(() => {
                                    const s = result.signature.signer
                                    switch (s.kind) {
                                        case 'account':
                                            return <AccountLink full addr={ss58Encode(s.id, chain.ss58)} acc={s.acc ?? undefined} />
                                        case 'evm':
                                            return <EvmAddrLink full addr={s.address} />
                                        case 'other':
                                            return (
                                                <span>
                                                    <Badge variant="idle" className="mr-2 font-sans">
                                                        {s.variant}
                                                    </Badge>
                                                    {s.value}
                                                </span>
                                            )
                                    }
                                })()}
                            </DetailRow>
                            <DetailRow label="Scheme">
                                <Badge variant="idle" className="font-sans">
                                    {result.signature.scheme}
                                </Badge>
                            </DetailRow>
                            <DetailRow label="Signature">
                                <span className="font-code text-xs">{result.signature.signature}</span>
                                <CopyBtn text={result.signature.signature} />
                            </DetailRow>
                        </DetailCard>
                    )}
                </>
            )}
        </div>
    )
}
