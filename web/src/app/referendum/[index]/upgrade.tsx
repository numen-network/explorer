import type {ReactNode} from 'react'
import {Runtime} from '@subsquid/substrate-runtime'
import {ReferendumLink} from '@/components/links'
import {CodeHash, DiffName, DiffSection, DiffValue, InterfaceOnlyTip, RuntimeDiffSections} from '@/components/RuntimeDiffTables'
import {Card} from '@/components/ui/card'
import type {ChainProps} from '@/lib/chain'
import {referendumRuntime, specVersionAt, type RuntimeCodeRow} from '@/lib/gql'
import {knownRuntime} from '@/lib/runtime'
import {runtimeDiff} from '@/lib/runtimeDiff'

function versionRows(code: RuntimeCodeRow, previous: Runtime, before: {index: number; hash: string} | null): ReactNode[][] {
    const version = previous.getConstant('System.Version') as {implVersion: number; transactionVersion: number}
    const changed = (name: string, was: number, is: number | null): ReactNode[][] => (is != null && is !== was ? [[<DiffName key="n" name={name} />, was, is]] : [])
    return [
        [<DiffName key="n" name="Code hash" />, before ? <CodeHash key="p" hash={before.hash} /> : <span className="text-muted-foreground">—</span>, <CodeHash key="v" hash={code.id} />],
        [
            <DiffName key="n" name="Spec version" />,
            <span key="p" className="inline-flex items-center gap-1.5">
                {previous.specVersion}
                {before && <ReferendumLink index={before.index} />}
            </span>,
            <DiffValue key="v" value={code.specVersion} />,
        ],
        ...changed('Impl version', version.implVersion, code.implVersion),
        ...changed('Transaction version', version.transactionVersion, code.transactionVersion),
    ]
}

// the proposed runtime against the one it replaces, the runtime at replacedAt
// or the current one while the referendum can still enact
export async function upgradePanel({index, replacedAt, headSpec, chain}: {index: number; replacedAt: number | null; headSpec: number; chain: ChainProps}) {
    const replaced = replacedAt != null ? await specVersionAt(replacedAt) : headSpec
    const {code, before} = await referendumRuntime(index, replaced ?? headSpec)
    const previous = knownRuntime(replaced ?? headSpec)
    const next = code.metadata && code.specVersion != null ? new Runtime({specName: code.specName!, specVersion: code.specVersion, implName: code.specName!, implVersion: code.implVersion!}, code.metadata) : null
    const diff = next && runtimeDiff(previous, next, chain.decimals, chain.symbol)
    return (
        <Card size="flush">
            <InterfaceOnlyTip className="mx-5 mt-4 inline-flex w-fit items-center gap-1 text-xs text-muted-foreground" />
            <DiffSection title="Spec" head={['Version', 'Previous', 'New Value']} rows={versionRows(code, previous, before)} />
            {diff && <RuntimeDiffSections diff={diff} />}
        </Card>
    )
}
