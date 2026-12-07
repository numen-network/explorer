'use client'

import {useId, useState} from 'react'
import {AlertCircle, CheckCircle2, Loader2, XCircle} from 'lucide-react'
import AccountLink from '@/components/AccountLink'
import {DetailCard, DetailRow} from '@/components/Detail'
import {EvmAddrLink} from '@/components/links'
import {Alert, AlertDescription} from '@/components/ui/alert'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Card} from '@/components/ui/card'
import {Input} from '@/components/ui/input'
import {Label} from '@/components/ui/label'
import {Textarea} from '@/components/ui/textarea'
import {
    VERIFY_FAIL_MSG,
    VERIFY_SUCCESS_MSG,
    verifyToolSignature,
    type VerifyResult,
} from '@/lib/toolsVerify'

export default function VerifyTool({chainSs58}: {chainSs58: number}) {
    const addrId = useId()
    const msgId = useId()
    const sigId = useId()
    const [address, setAddress] = useState('')
    const [message, setMessage] = useState('')
    const [signature, setSignature] = useState('')
    const [verifying, setVerifying] = useState(false)
    const [result, setResult] = useState<VerifyResult | null>(null)

    const canSubmit = address.trim().length > 0 && message.length > 0 && signature.trim().length > 0 && !verifying

    const verify = async () => {
        if (!canSubmit) return
        setVerifying(true)
        try {
            const verdict = await verifyToolSignature(address, message, signature, chainSs58)
            setResult(verdict)
        } catch (err) {
            setResult({ok: false, error: err instanceof Error ? err.message : VERIFY_FAIL_MSG})
        } finally {
            setVerifying(false)
        }
    }

    const reset = () => {
        setAddress('')
        setMessage('')
        setSignature('')
        setResult(null)
    }

    return (
        <div className="space-y-4">
            <Card size="flush" className="space-y-4 px-5 py-4">
                <div>
                    <h2 className="text-sm font-semibold">Verify Signature</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                        Verify a signed message against a Numen SS58 address, 32-byte Account ID, or EVM address (0x).
                    </p>
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={addrId} className="text-xs font-medium">
                        Address
                    </Label>
                    <Input
                        id={addrId}
                        spellCheck={false}
                        value={address}
                        onChange={e => {
                            setAddress(e.target.value)
                            setResult(null)
                        }}
                        placeholder="Enter the address for verification"
                        className="h-9 bg-background font-mono text-xs placeholder:text-dim sm:text-sm"
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={msgId} className="text-xs font-medium">
                        Message
                    </Label>
                    <Textarea
                        id={msgId}
                        rows={4}
                        spellCheck={false}
                        value={message}
                        onChange={e => {
                            setMessage(e.target.value)
                            setResult(null)
                        }}
                        placeholder="Enter the message for verification"
                        className="bg-background text-sm leading-5 placeholder:text-dim"
                    />
                </div>

                <div className="space-y-1.5">
                    <Label htmlFor={sigId} className="text-xs font-medium">
                        Signature
                    </Label>
                    <Textarea
                        id={sigId}
                        rows={2}
                        spellCheck={false}
                        value={signature}
                        onChange={e => {
                            setSignature(e.target.value)
                            setResult(null)
                        }}
                        placeholder="Enter the signature for verification"
                        className="bg-background font-code text-xs leading-5 break-all placeholder:text-dim"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" onClick={verify} disabled={!canSubmit}>
                        {verifying && <Loader2 className="animate-spin" />}
                        Verify Signature
                    </Button>
                    <Button type="button" variant="outline" onClick={reset} disabled={!address && !message && !signature && !result}>
                        Reset
                    </Button>
                </div>

                {result && !result.ok && (
                    <Alert variant="destructive" className="border-destructive/20 bg-destructive-soft">
                        <AlertCircle />
                        <AlertDescription>{result.error}</AlertDescription>
                    </Alert>
                )}
            </Card>

            {result && result.ok && (
                <DetailCard>
                    <div className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3 ${result.valid ? 'bg-good-soft/60' : 'bg-destructive-soft/60'}`}>
                        <div role="status" className={`flex items-center gap-2 text-sm font-semibold ${result.valid ? 'text-good' : 'text-destructive'}`}>
                            {result.valid ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
                            <span>{result.valid ? VERIFY_SUCCESS_MSG : VERIFY_FAIL_MSG}</span>
                        </div>
                        <Badge variant="idle">{result.scheme}</Badge>
                    </div>
                    <DetailRow label="Signer">
                        {result.signer.kind === 'substrate' ? (
                            <AccountLink full plain addr={result.signer.ss58} />
                        ) : (
                            <EvmAddrLink full plain addr={result.signer.address} />
                        )}
                    </DetailRow>
                    {!result.valid && result.recoveredAddress && (
                        <DetailRow label="Recovered address">
                            <EvmAddrLink full plain addr={result.recoveredAddress} />
                        </DetailRow>
                    )}
                    <DetailRow label="Scheme">{result.scheme}</DetailRow>
                    {result.messageFormat && <DetailRow label="Message format">{result.messageFormat}</DetailRow>}
                </DetailCard>
            )}
        </div>
    )
}
