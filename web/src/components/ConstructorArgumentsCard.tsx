import CopyBtn from '@/components/CopyBtn'
import {EvmValue} from '@/components/EvmValue'
import HelpTip from '@/components/HelpTip'
import {Card} from '@/components/ui/card'
import type {DecodedConstructorArgs, DecodedParam, DecodedValue} from '@/lib/evmCallData'

const CONSTRUCTOR_ARGS_TIP = 'The constructor arguments are ABI-Encoded and are the last bytes of the creation bytecode'

function isBlockValue(value: DecodedValue): boolean {
    return (value.kind === 'list' && value.items.length > 0) || (value.kind === 'tuple' && value.fields.length > 0)
}

function ArgLabel({param}: {param: DecodedParam}) {
    return (
        <>
            <span className="shrink-0 text-dim">Arg [{param.index}]:</span>
            <span className="min-w-0 wrap-anywhere text-muted-foreground">
                {param.name ? (
                    <>
                        <span className="text-foreground">{param.name}</span> ({param.type})
                    </>
                ) : (
                    `(${param.type})`
                )}
                :
            </span>
        </>
    )
}

function ArgRow({param}: {param: DecodedParam}) {
    if (isBlockValue(param.value)) {
        return (
            <div className="space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                    <ArgLabel param={param} />
                </div>
                <div className="min-w-0 pl-4">
                    <EvmValue value={param.value} />
                </div>
            </div>
        )
    }
    return (
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <ArgLabel param={param} />
            <span className="min-w-0 break-all">
                <EvmValue value={param.value} />
            </span>
        </div>
    )
}

export default function ConstructorArgumentsCard({args}: {args: DecodedConstructorArgs}) {
    return (
        <Card size="flush" className="divide-y">
            <div className="flex items-center px-5 py-2.5 text-sm font-semibold">
                <span className="min-w-0">
                    Constructor Arguments
                    <HelpTip text={CONSTRUCTOR_ARGS_TIP} />
                </span>
                <CopyBtn text={args.raw} />
            </div>
            <div tabIndex={0} className="max-h-48 overflow-y-auto px-5 py-3 font-code text-xs leading-5 break-all text-muted-foreground">
                {args.raw}
            </div>
            {args.params && args.params.length > 0 && (
                <div className="px-5 py-3">
                    <div className="mb-2 text-xs font-medium text-muted-foreground">Decoded View</div>
                    <div className="space-y-1.5 font-code text-xs leading-5">
                        {args.params.map(p => (
                            <ArgRow key={p.index} param={p} />
                        ))}
                    </div>
                </div>
            )}
        </Card>
    )
}
