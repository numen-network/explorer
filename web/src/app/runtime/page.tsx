import Link from '@/components/Link'
import {NONE} from '@/components/Detail'
import {BlockLink, ExtrinsicLink} from '@/components/links'
import Pager from '@/components/Pager'
import {FilterSelect} from '@/components/pills'
import SearchBox from '@/components/SearchBox'
import StatTile from '@/components/StatTile'
import {TabNav} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Card} from '@/components/ui/card'
import {withHeads} from '@/components/withHeads'
import {loadRuntimeFilters, runtimeFiltersUrl} from '@/lib/actionFilters'
import {chainProps} from '@/lib/chain'
import {datedOrGenesis} from '@/lib/config'
import {fmtInt} from '@/lib/format'
import {runtimeHistory} from '@/lib/gql'
import {paging} from '@/lib/paging'
import {knownRuntime, loadRuntimes} from '@/lib/runtime'
import {buildPalletConstants, constantDisplayText, runtimeConstantCount, runtimePalletCount, type RuntimeUpgradeEntry} from '@/lib/runtimeConstants'
import {runtimeDiff} from '@/lib/runtimeDiff'
import {ConstantsTable, UpgradesTable} from './runtime'

export const dynamic = 'force-dynamic'
export const metadata = {title: 'Runtime'}

async function RuntimePage(props: PageProps<'/runtime'>) {
    await loadRuntimes()
    const sp = await props.searchParams
    const raw = loadRuntimeFilters(sp)
    const tab = raw.tab ?? 'constants'
    const pg = paging(sp)
    const query = raw.q.trim()

    const [chain, versions] = await Promise.all([chainProps(), runtimeHistory()])
    const current = versions.at(-1) ?? null
    const currentRt = current ? knownRuntime(current.specVersion) : null
    const palletCount = currentRt ? runtimePalletCount(currentRt) : 0
    const constantCount = currentRt ? runtimeConstantCount(currentRt) : 0
    const currentIso = current ? datedOrGenesis(current.timestamp, current.firstBlock, chain.evmChainId) : null

    const allGroups = tab === 'constants' ? buildPalletConstants(versions, knownRuntime, chain.decimals, chain.symbol) : []
    const palletNames = allGroups.map(g => g.pallet)
    const pallet = tab === 'constants' && raw.pallet && palletNames.includes(raw.pallet) ? raw.pallet : ''

    const lowerQuery = query.toLowerCase()
    const matchesSearch = (g: (typeof allGroups)[number]['items'][number]) =>
        !lowerQuery ||
        g.pallet.toLowerCase().includes(lowerQuery) ||
        g.name.toLowerCase().includes(lowerQuery) ||
        g.doc.toLowerCase().includes(lowerQuery) ||
        constantDisplayText(g.value).toLowerCase().includes(lowerQuery)

    const searchedGroups = allGroups
        .map(g => ({pallet: g.pallet, items: g.items.filter(matchesSearch)}))
        .filter(g => g.items.length > 0)
    const countsByPallet = Object.fromEntries(allGroups.map(g => [g.pallet, searchedGroups.find(s => s.pallet === g.pallet)?.items.length ?? 0]))
    const allMatchedCount = searchedGroups.reduce((sum, g) => sum + g.items.length, 0)
    const visibleGroups = pallet ? searchedGroups.filter(g => g.pallet === pallet) : searchedGroups

    const upgrades: RuntimeUpgradeEntry[] =
        tab === 'upgrades'
            ? versions
                  .map((v, i): RuntimeUpgradeEntry => {
                      const rt = knownRuntime(v.specVersion)
                      const prev = i > 0 ? versions[i - 1] : null
                      const prevRt = prev ? knownRuntime(prev.specVersion) : null
                      return {
                          specVersion: v.specVersion,
                          specName: v.specName,
                          implVersion: v.implVersion,
                          prevImplVersion: prev?.implVersion ?? null,
                          transactionVersion: v.transactionVersion,
                          prevTransactionVersion: prev?.transactionVersion ?? null,
                          firstBlock: v.firstBlock,
                          validAt: datedOrGenesis(v.timestamp, v.firstBlock, chain.evmChainId),
                          codeHash: v.codeHash,
                          referendum: v.referendum,
                          extrinsicId: v.extrinsicId,
                          event: v.event,
                          current: i === versions.length - 1,
                          genesis: v.firstBlock === 0 && i === 0,
                          palletCount: runtimePalletCount(rt),
                          constantCount: runtimeConstantCount(rt),
                          diff: prevRt ? runtimeDiff(prevRt, rt, chain.decimals, chain.symbol) : null,
                      }
                  })
                  .toReversed()
            : []

    const pagedUpgrades = upgrades.slice(pg.offset, pg.offset + pg.size)
    const filterHref = (nextPallet: string) =>
        runtimeFiltersUrl('/runtime', {
            pallet: nextPallet || null,
            q: query || '',
        })

    return (
        <div>
            <div className="mt-6">
                <h1 className="text-lg font-semibold">Runtime</h1>
            </div>

            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                <StatTile
                    label="Spec version"
                    value={current ? String(current.specVersion) : NONE}
                    beside={[
                        {label: 'Pallets', value: fmtInt(palletCount)},
                        {label: 'Constants', value: fmtInt(constantCount)},
                    ]}
                    row
                    chips={
                        current
                            ? [
                                  {text: current.specName, note: 'spec', tone: 'fg'},
                                  {text: String(current.implVersion), note: 'impl', tone: 'idle'},
                                  {text: String(current.transactionVersion), note: 'tx', tone: 'idle'},
                              ]
                            : undefined
                    }
                />
                <StatTile
                    label="Upgrades"
                    value={fmtInt(Math.max(0, versions.length - 1))}
                    beside={[{label: 'Valid At', value: current ? <BlockLink height={current.firstBlock} /> : NONE}]}
                    row
                    foot={
                        current && (
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted-foreground">
                                {currentIso && <TimeCell iso={currentIso} cycle />}
                                {current.referendum ? (
                                    <Link href={`/referendum/${current.referendum.index}`} className="whitespace-nowrap hover:underline">
                                        <span className="text-primary">#{fmtInt(current.referendum.index)}</span>
                                        <span className="text-muted-foreground"> · referendum</span>
                                    </Link>
                                ) : current.extrinsicId ? (
                                    <span className="whitespace-nowrap">
                                        <ExtrinsicLink id={current.extrinsicId} />
                                        <span className="text-dim"> · extrinsic</span>
                                    </span>
                                ) : (
                                    <span className="whitespace-nowrap text-dim">Genesis</span>
                                )}
                            </div>
                        )
                    }
                />
            </div>

            <div className="mt-7">
                <TabNav
                    aria-label="Runtime"
                    items={[
                        {label: 'Constants', count: constantCount, href: '/runtime?tab=constants', active: tab === 'constants'},
                        {label: 'Upgrades', count: versions.length, href: '/runtime?tab=upgrades', active: tab === 'upgrades'},
                    ]}
                />
                {tab === 'constants' && (
                    <div className="mt-4">
                        {allGroups.length > 0 && (
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                                <FilterSelect
                                    label="Pallet"
                                    values={palletNames}
                                    counts={countsByPallet}
                                    allCount={allMatchedCount}
                                    value={pallet}
                                    href={filterHref}
                                />
                                <SearchBox placeholder="Search parameter or description" className="w-full sm:w-90" />
                            </div>
                        )}
                        <Card size="flush">
                            <ConstantsTable groups={visibleGroups} chain={chain} filtered={allGroups.length > 0 && !!(pallet || query)} />
                        </Card>
                    </div>
                )}
                {tab === 'upgrades' && (
                    <div className="mt-4">
                        <Card size="flush">
                            <UpgradesTable rows={pagedUpgrades} />
                        </Card>
                        {upgrades.length > 0 && <Pager paging={pg} total={upgrades.length} href="/runtime?tab=upgrades" />}
                    </div>
                )}
            </div>
        </div>
    )
}

export default withHeads(RuntimePage)
