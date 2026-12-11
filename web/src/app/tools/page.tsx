import {TabNav} from '@/components/Tabs'
import {withHeads} from '@/components/withHeads'
import {loadToolsFilters} from '@/lib/actionFilters'
import {chainDbHead, chainProps} from '@/lib/chain'
import {loadedSpecVersions, loadRuntimes, runsRevive} from '@/lib/runtime'
import {validateDecodeHex} from '@/lib/toolsDecode'
import {decodeHexPayload} from '@/lib/toolsDecodeServer'
import AddressTool from './AddressTool'
import DecodeTool from './DecodeTool'
import VerifyTool from './VerifyTool'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Tools'}

async function ToolsPage(props: PageProps<'/tools'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadToolsFilters(sp)
    const tab = raw.tab ?? 'address'
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    const revive = runsRevive(head.specVersion)
    const specVersions = loadedSpecVersions()
    const initialDecode = tab === 'decode' && validateDecodeHex(raw.hex).ok ? await decodeHexPayload(raw.hex) : null

    return (
        <div className="min-w-0">
            <h1 className="mt-6 text-lg font-semibold">Tools</h1>
            <div className="mt-3">
                <TabNav
                    aria-label="Tools"
                    items={[
                        {label: 'Address', href: '/tools?tab=address', active: tab === 'address'},
                        {label: 'Decode', href: '/tools?tab=decode', active: tab === 'decode'},
                        {label: 'Verify', href: '/tools?tab=verify', active: tab === 'verify'},
                    ]}
                />
                <div className="mt-4">
                    {tab === 'address' && <AddressTool chainSs58={chain.ss58} revive={revive} initialInput={raw.q} />}
                    {tab === 'decode' && <DecodeTool chain={chain} specVersions={specVersions} initialHex={raw.hex} initialResult={initialDecode} />}
                    {tab === 'verify' && <VerifyTool chainSs58={chain.ss58} />}
                </div>
            </div>
        </div>
    )
}

export default withHeads(ToolsPage)
