import type {ReactNode} from 'react'
import Link from '@/components/Link'
import {notFound} from 'next/navigation'
import Balance from '@/components/Balance'
import {AmountGroup, AmountRow, AmountRows, DetailCard, DetailRow} from '@/components/Detail'
import {TabStrips, panelTabs, type Panel} from '@/components/Tabs'
import {TimeCell} from '@/components/TimeCell'
import {Card} from '@/components/ui/card'
import {Empty, EmptyDescription, EmptyHeader, EmptyTitle} from '@/components/ui/empty'
import {BlockLink} from '@/components/links'
import NumenOnlyBadge from '@/components/NumenOnlyBadge'
import Approvals from '@/components/account/Approvals'
import BalanceBar from '@/components/account/BalanceBar'
import Charts from '@/components/account/Charts'
import Counterparties from '@/components/account/Counterparties'
import {delegationsOf, rowCount} from '@/components/account/delegates'
import Extrinsics from '@/components/account/Extrinsics'
import {AccountDelegationsPanel, AccountDelegatorsPanel, AccountVotesPanel} from '@/components/account/GovernancePanels'
import Header from '@/components/account/Header'
import Holdings from '@/components/account/Holdings'
import Identity from '@/components/account/Identity'
import Locks from '@/components/account/Locks'
import Mining from '@/components/account/Mining'
import {MultisigAddressOps, MultisigMemberships, MultisigSignatories, MultisigSignatoryOps} from '@/components/account/Multisig'
import Proposed from '@/components/account/Proposed'
import Proxies from '@/components/account/Proxies'
import ReceivedJudgements from '@/components/account/ReceivedJudgements'
import Registrar, {RegistrarCurrent, RegistrarTile} from '@/components/account/Registrar'
import Subs from '@/components/account/Subs'
import Timeline from '@/components/account/Timeline'
import TokenTransfers from '@/components/account/TokenTransfers'
import Transfers from '@/components/account/Transfers'
import Treasury from '@/components/account/Treasury'
import Validator, {ValidatorHead, ValidatorRewards} from '@/components/account/Validator'
import ValidatorTimeline from '@/components/account/ValidatorTimeline'
import Vesting from '@/components/account/Vesting'
import {controlRefIds, controlRoles, lockRows, multisigRole, schedules, tabHref, type Role, type TabCtx} from '@/components/account/shared'
import {chainDbHead, chainProps} from '@/lib/chain'
import {shortAddr} from '@/components/AddressText'
import {AddrMark} from '@/components/addrHot'
import {votesPower} from '@/lib/conviction'
import {isH256, isRevivePaddedAccount} from '@/lib/evm'
import {fmtInt, fmtPct} from '@/lib/format'
import {accountMeta, accountRefs, accountSummary, blockTime, evmCounts, seatCounts, type AccountRef} from '@/lib/gql'
import {formatAccountMeta, pageMeta} from '@/lib/metadata'
import {identityJudgements} from '@/lib/identity'
import {loadRuntimes, runsRevive} from '@/lib/runtime'
import {ss58Encode, ss58TryDecode} from '@/lib/ss58'
import {CONFIG, datedOrGenesis, wellKnownAccount} from '@/lib/config'
import {withHeads} from '@/components/withHeads'

export const dynamic = 'force-dynamic'

// a url names the account by an ss58 address of any prefix or its 32 byte hex id
const accountHex = (raw: string) => (isH256(raw) ? raw.toLowerCase() : ss58TryDecode(raw))

export async function generateMetadata(props: PageProps<'/account/[id]'>) {
    const {id} = await props.params
    const hex = accountHex(id)
    try {
        const chain = await chainProps()
        if (!hex) return pageMeta(`Account ${shortAddr(id)}`)
        const addr = ss58Encode(hex, chain.ss58)
        const {accountById} = await accountMeta(hex)
        return formatAccountMeta(hex, addr, accountById, chain)
    } catch {
        return pageMeta(`Account ${shortAddr(id)}`)
    }
}

function NotActivated({hex, addr, symbol}: {hex: string; addr: string; symbol: string}) {
    return (
        <div>
            <Header a={{id: hex}} addr={addr} roles={[]} />
            <Card size="flush" className="mt-4">
                <Empty className="py-12 text-wrap">
                    <EmptyHeader className="gap-2">
                        <EmptyTitle className="text-lg font-semibold tracking-normal">Not activated</EmptyTitle>
                        <EmptyDescription className="text-sm">This account has not been activated. You can activate it by transferring {symbol} to it.</EmptyDescription>
                    </EmptyHeader>
                </Empty>
            </Card>
        </div>
    )
}

async function AccountPage(props: PageProps<'/account/[id]'>) {
    const {id: raw} = await props.params
    const [chain, head] = await Promise.all([chainProps(), chainDbHead()])
    await loadRuntimes(head.specVersion)
    const revive = runsRevive(head.specVersion)
    const hex = accountHex(raw)
    if (!hex) notFound()
    const numenOnlyEvm = revive && !isRevivePaddedAccount(hex)
    const addr = ss58Encode(hex, chain.ss58)

    const sp = await props.searchParams
    const s = await accountSummary(hex)
    const a = s.accountById
    if (!a) return <NotActivated hex={hex} addr={addr} symbol={chain.symbol} />

    const refIds = controlRefIds(s)
    const registrar = s.registrar[0]
    const [evm, lastActiveTime, refs, seat] = await Promise.all([
        a.evmAddress ? evmCounts(a.evmAddress) : {transfers: 0, holdings: 0, approvals: 0, approvalEvents: 0, contracts: 0, tokens: 0},
        a.lastActiveBlock != null ? blockTime(a.lastActiveBlock) : null,
        refIds.length > 0 ? accountRefs(refIds).then(r => new Map(r.accounts.map(acc => [acc.id, acc]))) : new Map<string, AccountRef>(),
        registrar ? seatCounts(registrar.index) : null,
    ])

    const ctx: TabCtx = {hex, addr, chain, sp}
    const validator = s.validators[0]
    const minedBlocks = a.minedBlocks
    const locks = lockRows(a, addr, validator, s)
    const vest = schedules(a.vestingJson)
    const hasIdentity = a.identityJson != null || a.identitySuper != null
    const judgements = identityJudgements(a.identityJson)

    const free = BigInt(a.free)
    const reserved = BigInt(a.reserved)
    const frozen = BigInt(a.frozen)
    const transferable = BigInt(a.transferable)
    const locked = BigInt(a.balance) - transferable
    const share = (part: bigint) => (a.balance === '0' ? undefined : fmtPct(part, a.balance))

    const maxTrackVotes = BigInt(s.delegateById?.maxTrackVotes ?? 0)

    const roles: Role[] = []
    if (hex === chain.treasuryAccount) roles.push({text: CONFIG.wellKnown.treasury.label, tone: 'primary'})
    if (s.prime.length > 0) roles.push({text: CONFIG.wellKnown.prime.label, tone: 'warn'})
    const known = wellKnownAccount(a.evmAddress ?? hex, chain.evmChainId)
    if (known) roles.push({text: known.label, tone: 'primary'})
    if (validator) roles.push({text: validator.active ? 'Active validator' : 'Validator', tone: validator.active ? 'pos' : 'idle'})
    if (minedBlocks > 0) roles.push({text: 'Miner', tone: 'primary'})
    if (registrar) roles.push({text: `Registrar #${registrar.index}`, tone: 'primary'})
    if (evm.tokens > 0) roles.push({text: evm.tokens > 1 ? `Token issuer · ${fmtInt(evm.tokens)}` : 'Token issuer', tone: 'primary'})
    if (evm.contracts > evm.tokens) roles.push({text: 'Contract deployer', tone: 'idle'})
    if (s.nTreasuryBeneficiary.totalCount > 0) roles.push({text: 'Treasury beneficiary', tone: 'idle'})
    if (s.curated.totalCount + s.childCurated.totalCount > 0) roles.push({text: 'Bounty curator', tone: 'idle'})
    if (s.nDelegIn.totalCount > 0) roles.push({text: 'Delegate', tone: 'idle'})
    if (s.multisigById) roles.push(multisigRole(s.multisigById, refs, chain))
    if (s.nProxyIn.totalCount > 0) roles.push({text: 'Proxy', tone: 'idle'})
    roles.push(...controlRoles(s, refs, chain))

    const rawTab = typeof sp.tab === 'string' ? sp.tab : undefined
    const rawView = typeof sp.view === 'string' ? sp.view : undefined
    const rawMtab = typeof sp.mtab === 'string' ? sp.mtab : undefined

    const msig = s.multisigById
    let slug = rawTab
    let subView = rawView
    switch (rawTab) {
        case 'direct-votes':
            slug = 'votes'
            subView = 'direct'
            break
        case 'direct-vote-history':
            slug = 'votes'
            subView = 'direct-history'
            break
        case 'delegated-votes':
            slug = 'votes'
            subView = 'delegated'
            break
        case 'delegated-vote-history':
            slug = 'votes'
            subView = 'delegated-history'
            break
        case 'delegator-tracks':
            slug = 'delegators'
            subView = 'tracks'
            break
        case 'delegator-history':
            slug = 'delegators'
            subView = 'history'
            break
        case 'delegation-history':
            slug = 'delegations'
            subView = 'history'
            break
        case 'multisig':
            if (msig == null) slug = 'multisig-signatory'
            else if (rawMtab === 'signatories') slug = 'multisig-signatories'
            break
        case 'multisig-signatory':
            if (rawMtab === 'memberships') slug = 'multisig-memberships'
            break
    }

    const voteCounts = {
        direct: s.nVotes.totalCount,
        directHistory: s.nVoteHistory.totalCount,
        delegated: s.nDelegatedVotes.totalCount,
        delegatedHistory: s.nDelegatedVoteHistory.totalCount,
    }
    const hasVotes = voteCounts.direct + voteCounts.directHistory + voteCounts.delegated + voteCounts.delegatedHistory > 0
    const delegations = delegationsOf(s.delegationSteps)

    const panels: Panel[] = [{slug: 'transfers', label: 'Native', group: 'Transfers', count: s.nTransfers.totalCount, body: () => <Transfers {...ctx} />}]
    if (a.evmAddress) panels.push({slug: 'tokens', label: 'ERC20', group: 'Transfers', count: evm.transfers, body: () => <TokenTransfers {...ctx} evm={a.evmAddress!} />})
    if (s.nTransfers.totalCount + evm.transfers > 0) panels.push({slug: 'counterparties', label: 'Counterparties', group: 'Transfers', body: () => <Counterparties {...ctx} evm={a.evmAddress} native={s.nTransfers.totalCount > 0} />})
    if (evm.holdings > 0) panels.push({slug: 'holdings', label: 'Tokens', count: evm.holdings, body: () => <Holdings {...ctx} evm={a.evmAddress!} />})
    if (a.evmAddress && (evm.approvals > 0 || evm.approvalEvents > 0)) {
        panels.push({slug: 'approvals', label: 'Approvals', count: evm.approvals, body: () => <Approvals {...ctx} evm={a.evmAddress!} />})
    }
    panels.push({slug: 'extrinsics', label: 'Extrinsics', count: s.nExtrinsics.totalCount, body: () => <Extrinsics {...ctx} />})
    if (locks.length > 0) panels.push({slug: 'locks', label: 'Locks', count: locks.length, body: () => <Locks rows={locks} chain={chain} />})
    if (vest.length > 0) panels.push({slug: 'vesting', label: 'Vesting', count: vest.length, body: () => <Vesting vest={vest} inLock={BigInt(a.locksJson?.find(l => l.id === 'vesting')?.amount ?? 0)} chain={chain} />})
    if (hasIdentity) panels.push({slug: 'direct', label: 'Direct', group: 'Identity', body: () => <Identity a={a} chain={chain} />})
    if (s.nSubs.totalCount > 0) panels.push({slug: 'subs', label: 'Sub', group: 'Identity', count: s.nSubs.totalCount, body: () => <Subs {...ctx} />})
    if (judgements.length > 0)
        panels.push({slug: 'judgements-received', label: 'Judgements', group: 'Identity', count: judgements.length, body: () => <ReceivedJudgements judgements={judgements} chain={chain} />})
    // an account that cleared its identity keeps every event it ever raised, so
    // the tab answers to its own rows rather than to the identity standing now
    if (s.nTimeline.totalCount > 0)
        panels.push({slug: 'timeline', label: 'Timeline', group: 'Identity', count: s.nTimeline.totalCount, body: () => <Timeline {...ctx} />})
    if (registrar && seat) {
        panels.push({slug: 'registrar-current', label: 'Current', group: 'Registrar', count: seat.current, body: () => <RegistrarCurrent {...ctx} r={registrar} total={seat.current} />})
        panels.push({slug: 'registrar', label: 'History', group: 'Registrar', count: seat.history, body: () => <Registrar {...ctx} r={registrar} />})
    }
    // an exemption alone leaves no Validator row, so the steps answer for themselves
    if (s.nValidatorSteps.totalCount > 0)
        panels.push({slug: 'validator-timeline', label: 'Timeline', group: 'Validator', count: s.nValidatorSteps.totalCount, body: () => <ValidatorTimeline {...ctx} />})
    if (validator && chain.burnUntil != null)
        panels.push({slug: 'validator-rewards', label: 'Rewards', group: 'Validator', count: s.nValidatorPayouts.totalCount, body: () => <ValidatorRewards {...ctx} total={s.nValidatorPayouts.totalCount} />})
    if (validator) panels.push({slug: 'validator', label: 'Offences', group: 'Validator', count: s.nOffences.totalCount, body: () => <Validator {...ctx} />})
    if (minedBlocks > 0) panels.push({slug: 'mining', label: 'Mining', count: minedBlocks, body: () => <Mining {...ctx} days={s.minerDays} total={minedBlocks} rewards={BigInt(a.minedRewards)} fees={BigInt(a.minedFees)} />})
    if (s.nProxyOut.totalCount + s.nProxyIn.totalCount > 0)
        panels.push({slug: 'proxies', label: 'Proxies', count: s.nProxyOut.totalCount + s.nProxyIn.totalCount, body: () => <Proxies {...ctx} />})
    if (msig) {
        panels.push({slug: 'multisig', label: 'Operations', group: 'Multisig', count: msig.operations, body: () => <MultisigAddressOps {...ctx} />})
        panels.push({slug: 'multisig-signatories', label: 'Signatories', group: 'Multisig', count: msig.signatories.length, body: () => <MultisigSignatories hex={hex} chain={chain} set={msig} />})
    }
    if (s.nMultisigSigner.totalCount > 0) {
        panels.push({slug: 'multisig-signatory', label: msig ? 'Signed ops' : 'Operations', group: 'Multisig', count: s.nMultisigSigner.totalCount, body: () => <MultisigSignatoryOps {...ctx} />})
        panels.push({slug: 'multisig-memberships', label: 'Memberships', group: 'Multisig', count: s.nMemberships.totalCount, body: () => <MultisigMemberships {...ctx} />})
    }
    if (hasVotes)
        panels.push({
            slug: 'votes',
            label: 'Votes',
            group: 'Governance',
            count: voteCounts.direct + voteCounts.delegated,
            body: () => <AccountVotesPanel {...ctx} voting={a} counts={voteCounts} view={subView} />,
        })
    if (s.delegateById != null || s.nReceivedHistory.totalCount > 0)
        panels.push({
            slug: 'delegators',
            label: 'Delegators',
            group: 'Governance',
            count: s.nDelegIn.totalCount,
            body: () => <AccountDelegatorsPanel {...ctx} delegate={s.delegateById} historyCount={s.nReceivedHistory.totalCount} view={subView} />,
        })
    if (delegations.length > 0 || s.nDelegHistory.totalCount > 0)
        panels.push({
            slug: 'delegations',
            label: 'Delegations',
            group: 'Governance',
            count: rowCount(delegations),
            body: () => <AccountDelegationsPanel {...ctx} delegations={delegations} historyCount={s.nDelegHistory.totalCount} view={subView} />,
        })
    if (s.nProposed.totalCount > 0) panels.push({slug: 'proposed', label: 'Proposed', group: 'Governance', count: s.nProposed.totalCount, body: () => <Proposed {...ctx} />})
    if (s.nTreasury.totalCount > 0) panels.push({slug: 'treasury', label: 'Treasury', group: 'Governance', count: s.nTreasury.totalCount, body: () => <Treasury {...ctx} received={a} />})
    if (s.nAccountDays.totalCount > 0) panels.push({slug: 'charts', label: 'Charts', body: () => <Charts {...ctx} />})

    // what a group shows above its tab strip, whichever of its tabs is open
    const groupHeads: Record<string, () => ReactNode> = {}
    if (validator) groupHeads.Validator = () => <ValidatorHead hex={hex} chain={chain} v={validator} />
    if (registrar && seat) groupHeads.Registrar = () => <RegistrarTile r={registrar} chain={chain} pending={seat.pending} latestExtrinsic={seat.latestExtrinsic} className="mt-4" />

    const tabs = panelTabs(panels, slug, s => tabHref(addr, s))

    return (
        <div>
            <Header a={a} addr={addr} roles={roles} />

            <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
                <div className="flex min-w-0 flex-col">
                    <DetailCard title="Balance" className="flex-1 sm:[--detail-label:8.5rem]">
                        <AmountRows>
                            <AmountGroup>
                                <AmountRow label="Total">
                                    <Balance planck={a.balance} chain={chain} />
                                    <BalanceBar transferable={transferable} locked={locked} />
                                </AmountRow>
                                <AmountRow label="Transferable *" mark="good" share={share(transferable)}>
                                    <Balance planck={transferable} chain={chain} />
                                </AmountRow>
                                <AmountRow label="Locked *" mark="dim" share={share(locked)}>
                                    <Balance planck={locked} chain={chain} />
                                </AmountRow>
                            </AmountGroup>
                            <AmountRow label="Free">
                                <Balance planck={free} chain={chain} />
                            </AmountRow>
                            <AmountRow label="Reserved">
                                <Balance planck={reserved} chain={chain} />
                            </AmountRow>
                            <AmountRow label="Frozen">
                                <Balance planck={frozen} chain={chain} />
                            </AmountRow>
                        </AmountRows>
                    </DetailCard>
                    <div className="mt-2 px-1 text-xs text-dim">* computed from on-chain data, not raw on-chain data</div>
                </div>
                <div className="flex min-w-0 flex-col">
                    <DetailCard title="Details" className="flex-1 sm:[--detail-label:8.5rem]">
                        <AmountRows>
                            <AmountRow label="Votes power **">
                                <Balance planck={votesPower(a.balance, maxTrackVotes)} chain={chain} />
                            </AmountRow>
                            <AmountRow label="Max delegations">
                                <Balance planck={maxTrackVotes} chain={chain} />
                            </AmountRow>
                        </AmountRows>
                        <DetailRow label="Nonce">{fmtInt(a.nonce)}</DetailRow>
                        <DetailRow label="First seen">
                            <BlockLink height={a.firstSeenBlock} />
                            <span className="ml-3 text-muted-foreground">
                                <TimeCell iso={datedOrGenesis(a.firstSeenTimestamp, a.firstSeenBlock, chain.evmChainId)} cycle />
                            </span>
                        </DetailRow>
                        {a.lastActiveBlock != null && (
                            <DetailRow label="Last active">
                                <BlockLink height={a.lastActiveBlock} />
                                <span className="ml-3 text-muted-foreground">
                                    <TimeCell iso={lastActiveTime} cycle />
                                </span>
                            </DetailRow>
                        )}
                        {a.evmAddress && (
                            <DetailRow label={!revive ? 'EVM origin' : numenOnlyEvm ? '0x address' : 'EVM address'}>
                                <span className={numenOnlyEvm ? 'inline-flex flex-wrap items-center gap-x-2 gap-y-1' : undefined}>
                                    <AddrMark addr={a.evmAddress} render={<Link href={`/address/${a.evmAddress}`} className="text-primary hover:underline" />}>
                                        {a.evmAddress}
                                    </AddrMark>
                                    {numenOnlyEvm && <NumenOnlyBadge />}
                                    {!revive && (
                                        <>
                                            {' '}
                                            <span className="ml-1 text-xs text-dim">mapped account of this H160</span>
                                        </>
                                    )}
                                </span>
                            </DetailRow>
                        )}
                    </DetailCard>
                    <div className="mt-2 px-1 text-xs text-dim">** balance × 6 + max delegated votes on one track</div>
                </div>
            </div>

            <div className="mt-7">
                <TabStrips aria-label="Account" tabs={tabs}>
                    {tabs.active.group && groupHeads[tabs.active.group]?.()}
                </TabStrips>
                <div className="mt-4">{tabs.active.body()}</div>
            </div>
        </div>
    )
}

export default withHeads(AccountPage)
