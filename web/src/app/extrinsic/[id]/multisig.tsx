import Link from '@/components/Link'
import AccountLink from '@/components/AccountLink'
import {qualified} from '@/components/calls'
import CopyBtn from '@/components/CopyBtn'
import {DetailCard, DetailRow, NONE} from '@/components/Detail'
import {ExtrinsicLink} from '@/components/links'
import {MultisigStatusBadge} from '@/components/multisig'
import {dispatchErrorDoc, dispatchErrorName} from '@/lib/args'
import type {ChainProps} from '@/lib/chain'
import {fmtInt, shortHash} from '@/lib/format'
import type {ExtrinsicMultisigOp} from '@/lib/gql'
import {multisigStateOf} from '@/lib/multisig'
import {ss58Encode} from '@/lib/ss58'
import {variantValue} from '@/lib/variant'

function MultisigResult({op, extrinsicId, fallbackSpec}: {op: ExtrinsicMultisigOp; extrinsicId: string; fallbackSpec: number}) {
    const state = multisigStateOf(op)
    if (state === 'failed') {
        const err = variantValue(op.result)
        const spec = op.call?.specVersion ?? fallbackSpec
        const name = dispatchErrorName(err, spec)
        const doc = dispatchErrorDoc(err, spec)
        return (
            <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <MultisigStatusBadge state={state} errorName={name} errorDoc={doc} />
                {name && <span className="text-xs text-muted-foreground">{name}</span>}
            </span>
        )
    }
    if (state === 'cancelled') {
        return (
            <span className="inline-flex flex-wrap items-center gap-2">
                <MultisigStatusBadge state={state} />
                {op.cancelledIn && op.cancelledIn !== extrinsicId && (
                    <span className="text-xs">
                        <ExtrinsicLink id={op.cancelledIn} />
                    </span>
                )}
            </span>
        )
    }
    return <MultisigStatusBadge state={state} />
}

export function MultisigPanel({ops, extrinsicId, specVersion, chain}: {ops: ExtrinsicMultisigOp[]; extrinsicId: string; specVersion: number; chain: ChainProps}) {
    const many = ops.length > 1
    return (
        <div className="space-y-4">
            {ops.map(op => (
                <DetailCard key={op.id} title={many ? (op.call ? qualified(op.call) : shortHash(op.callHash)) : undefined}>
                    <DetailRow label="Call hash">
                        {op.stored ? (
                            <Link href={`/multisig/${encodeURIComponent(op.id)}`} className="text-primary hover:underline">
                                {op.callHash}
                            </Link>
                        ) : (
                            op.callHash
                        )}
                        <CopyBtn text={op.callHash} />
                    </DetailRow>
                    <DetailRow label="Multisig address">
                        <AccountLink full addr={ss58Encode(op.multisig.id, chain.ss58)} acc={op.multisig} />
                    </DetailRow>
                    <DetailRow label="Threshold">
                        {fmtInt(op.threshold)} of {fmtInt(op.signatoriesCount)}
                    </DetailRow>
                    <DetailRow label="Signature list">
                        <ol className="space-y-1.5">
                            {op.approvals.map((step, i) => (
                                <li key={step.account.id} className="flex items-baseline gap-2">
                                    <span className="shrink-0 text-xs text-muted-foreground">{i + 1}.</span>
                                    <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                        <AccountLink full addr={ss58Encode(step.account.id, chain.ss58)} acc={step.account} />
                                        {step.extrinsic && step.extrinsic !== extrinsicId && (
                                            <span className="text-xs">
                                                <ExtrinsicLink id={step.extrinsic} />
                                            </span>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </DetailRow>
                    <DetailRow label="Executed by">
                        {op.executor ? (
                            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <AccountLink full addr={ss58Encode(op.executor.account.id, chain.ss58)} acc={op.executor.account} />
                                {op.executor.extrinsic && op.executor.extrinsic !== extrinsicId && (
                                    <span className="text-xs">
                                        <ExtrinsicLink id={op.executor.extrinsic} />
                                    </span>
                                )}
                            </div>
                        ) : (
                            NONE
                        )}
                    </DetailRow>
                    <DetailRow label="Result">
                        <MultisigResult op={op} extrinsicId={extrinsicId} fallbackSpec={specVersion} />
                    </DetailRow>
                </DetailCard>
            ))}
        </div>
    )
}
