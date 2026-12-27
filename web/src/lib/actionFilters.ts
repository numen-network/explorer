import {createLoader, createSerializer, parseAsString, parseAsStringLiteral} from 'nuqs/server'
import {REFERENDUM_TYPES} from './referendum'

export const ACTION_KINDS = ['vote', 'remove', 'delegate', 'undelegate'] as const
export const ACTION_MOVES = ['approval-up', 'approval-down', 'support-up', 'support-down'] as const

export type ActionKind = (typeof ACTION_KINDS)[number]
export type ActionMove = (typeof ACTION_MOVES)[number]

// the text of a search box, read by the server the same way the box writes it
export const searchFilter = {q: parseAsString.withDefault('')}

export const loadSearch = createLoader(searchFilter)

// the filters of a referendum's action list as the url carries them, read by
// the server the same way the list writes them
export const actionFilters = {
    ...searchFilter,
    action: parseAsStringLiteral(ACTION_KINDS),
    impact: parseAsStringLiteral(ACTION_MOVES),
}

export const loadActionFilters = createLoader(actionFilters)

export const actionFiltersUrl = createSerializer(actionFilters)

export const DELEGATION_SORTS = ['conviction', 'capital', 'votes', 'since'] as const
export type DelegationSortBy = (typeof DELEGATION_SORTS)[number]
export interface DelegationSort {
    by: DelegationSortBy
    dir: 'asc' | 'desc'
}

// how the delegator list is sorted, capital biggest first unless the url says otherwise
export const delegationSortFilter = {
    sort: parseAsStringLiteral(DELEGATION_SORTS).withDefault('capital'),
    order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('desc'),
}

export const loadDelegationSort = createLoader(delegationSortFilter)

export const COUNTERPARTY_SORTS = ['in-volume', 'in-count', 'out-volume', 'out-count'] as const
export type CounterpartySort = (typeof COUNTERPARTY_SORTS)[number]

// whose transfers the counterparty list sums, the native token unless the url
// names a token contract, and the column it runs down, biggest first
export const counterpartyFilter = {
    token: parseAsString.withDefault(''),
    sort: parseAsStringLiteral(COUNTERPARTY_SORTS).withDefault('in-volume'),
}

export const loadCounterparty = createLoader(counterpartyFilter)

export const VALIDATOR_STATES = ['Active', 'Pending', 'ExitRequested', 'Kicked', 'Released'] as const
export type ValidatorState = (typeof VALIDATOR_STATES)[number]

export const VALIDATOR_SORTS = ['locked', 'bonded'] as const
export type ValidatorSortBy = (typeof VALIDATOR_SORTS)[number]
export interface ValidatorSort {
    by: ValidatorSortBy
    dir: 'asc' | 'desc'
}

// the validator list's status and order as the url carries them, the order
// left out of it while the list runs by last session
export const validatorFilters = {
    ...searchFilter,
    status: parseAsStringLiteral(VALIDATOR_STATES),
    sort: parseAsStringLiteral(VALIDATOR_SORTS),
    order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('desc'),
}

export const loadValidatorFilters = createLoader(validatorFilters)

export const IDENTITY_TABS = ['identities', 'pending', 'registrars'] as const
export type IdentityTab = (typeof IDENTITY_TABS)[number]

export const identityFilters = {
    tab: parseAsStringLiteral(IDENTITY_TABS),
    ...searchFilter,
}

export const loadIdentityFilters = createLoader(identityFilters)
export const identityFiltersUrl = createSerializer(identityFilters)

export const USERNAME_TABS = ['usernames', 'authorities'] as const
export type UsernameTab = (typeof USERNAME_TABS)[number]

export const USERNAME_STATUSES = ['Active', 'Pending', 'Unbinding'] as const
export type UsernameStatus = (typeof USERNAME_STATUSES)[number]

// the usernames list's suffix and status as the url carries them, every value while left out
export const usernameFilters = {
    tab: parseAsStringLiteral(USERNAME_TABS),
    ...searchFilter,
    suffix: parseAsString.withDefault(''),
    status: parseAsStringLiteral(USERNAME_STATUSES),
}

export const loadUsernameFilters = createLoader(usernameFilters)
export const usernameFiltersUrl = createSerializer(usernameFilters)

// the delegate the delegated vote list narrows to, every delegate when unset
export const delegateFilter = {delegate: parseAsString.withDefault('')}

export const loadDelegateFilter = createLoader(delegateFilter)

export const GOV_TABS = ['referenda', 'tracks', 'voters', 'statistics'] as const
export type GovTab = (typeof GOV_TABS)[number]

export const DELEGATION_TABS = ['delegates', 'delegators'] as const
export type DelegationTab = (typeof DELEGATION_TABS)[number]

export const TREASURY_TABS = ['spends', 'bounties'] as const
export type TreasuryTab = (typeof TREASURY_TABS)[number]

export const PRIME_TABS = ['calls', 'keys'] as const
export type PrimeTab = (typeof PRIME_TABS)[number]

export const RUNTIME_TABS = ['constants', 'upgrades'] as const
export type RuntimeTab = (typeof RUNTIME_TABS)[number]

export const SCHEDULER_TABS = ['scheduled', 'executed'] as const
export type SchedulerTab = (typeof SCHEDULER_TABS)[number]

export const SPEND_KINDS = ['spend_local', 'spend'] as const

export const PRIME_PALLETS = ['Prime', 'Referenda', 'Validator', 'Treasury', 'Bounties', 'ChildBounties', 'Identity'] as const
export type PrimePallet = (typeof PRIME_PALLETS)[number]

export const PREIMAGE_STATUSES = ['Requested', 'Unrequested', 'Cleared'] as const
export type PreimageStatus = (typeof PREIMAGE_STATUSES)[number]

export const SCHEDULER_RESULTS = ['Success', 'Failed', 'CallUnavailable', 'PermanentlyOverweight'] as const
export type SchedulerResult = (typeof SCHEDULER_RESULTS)[number]

export const SCHEDULER_RESULT_LABEL: Record<SchedulerResult, string> = {
    Success: 'Success',
    Failed: 'Failed',
    CallUnavailable: 'Call unavailable',
    PermanentlyOverweight: 'Permanently overweight',
}

export const REFERENDUM_SORTS = ['activity'] as const
export type ReferendumSort = (typeof REFERENDUM_SORTS)[number]

export const governanceFilters = {
    tab: parseAsStringLiteral(GOV_TABS),
    status: parseAsString,
    type: parseAsStringLiteral(REFERENDUM_TYPES),
    track: parseAsString,
    sort: parseAsStringLiteral(REFERENDUM_SORTS),
}

export const loadGovernanceFilters = createLoader(governanceFilters)
export const governanceFiltersUrl = createSerializer(governanceFilters)

export const delegationFilters = {
    tab: parseAsStringLiteral(DELEGATION_TABS),
    track: parseAsString,
}

export const loadDelegationFilters = createLoader(delegationFilters)
export const delegationFiltersUrl = createSerializer(delegationFilters)

export const treasuryFilters = {
    tab: parseAsStringLiteral(TREASURY_TABS),
    kind: parseAsStringLiteral(SPEND_KINDS),
    status: parseAsString,
    track: parseAsString,
}

export const loadTreasuryFilters = createLoader(treasuryFilters)
export const treasuryFiltersUrl = createSerializer(treasuryFilters)

export const primeFilters = {
    tab: parseAsStringLiteral(PRIME_TABS),
    pallet: parseAsString,
}

export const loadPrimeFilters = createLoader(primeFilters)
export const primeFiltersUrl = createSerializer(primeFilters)

export const runtimeFilters = {
    tab: parseAsStringLiteral(RUNTIME_TABS),
    pallet: parseAsString,
    ...searchFilter,
}

export const loadRuntimeFilters = createLoader(runtimeFilters)
export const runtimeFiltersUrl = createSerializer(runtimeFilters)

export const preimageFilters = {
    ...searchFilter,
    status: parseAsString,
}

export const loadPreimageFilters = createLoader(preimageFilters)
export const preimageFiltersUrl = createSerializer(preimageFilters)

export const schedulerFilters = {
    tab: parseAsStringLiteral(SCHEDULER_TABS),
    status: parseAsString,
    pallet: parseAsString,
}

export const loadSchedulerFilters = createLoader(schedulerFilters)
export const schedulerFiltersUrl = createSerializer(schedulerFilters)

const PG_INT_MAX = 2_147_483_647

// the single UTC day inspected in a breakdown table
export const dayFilter = {day: parseAsString.withDefault('')}

// the contract event list's event topic and block height as the url carries them
export const contractEventsFilters = {
    event: parseAsString.withDefault(''),
    block: parseAsString.withDefault(''),
}

export const loadContractEventsFilters = createLoader(contractEventsFilters)

export const contractEventsFiltersUrl = createSerializer({
    tab: parseAsString,
    ...contractEventsFilters,
})

export const CONTRACT_VIEWS = ['code', 'read', 'proxyread'] as const
export type ContractView = (typeof CONTRACT_VIEWS)[number]

export const contractViewFilters = {
    view: parseAsStringLiteral(CONTRACT_VIEWS).withDefault('code'),
    func: parseAsString.withDefault(''),
}

export const CONTRACT_STATUSES = ['verified', 'unverified'] as const
export type ContractStatus = (typeof CONTRACT_STATUSES)[number]

export const CONTRACT_SORTS = ['calls', 'deployed', 'active'] as const
export type ContractSortBy = (typeof CONTRACT_SORTS)[number]
export interface ContractSort {
    by: ContractSortBy
    dir: 'asc' | 'desc'
}

// the contracts list's verification filter, search and sort as the url carries them;
// calls descending is the default order so it stays out of the url
export const contractsListFilters = {
    ...searchFilter,
    status: parseAsStringLiteral(CONTRACT_STATUSES),
    sort: parseAsStringLiteral(CONTRACT_SORTS).withDefault('calls'),
    order: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('desc'),
}

export const loadContractsListFilters = createLoader(contractsListFilters)

export const PUBLISHED_CONTRACTS_ORDERS = ['asc', 'desc'] as const
export type PublishedContractsOrder = (typeof PUBLISHED_CONTRACTS_ORDERS)[number]

// newest deployments first unless the url asks for ascending order
export const publishedContractsOrder = {
    order: parseAsStringLiteral(PUBLISHED_CONTRACTS_ORDERS).withDefault('desc'),
}

export const loadPublishedContractsOrder = createLoader(publishedContractsOrder)

export const NFT_INVENTORY_ORDERS = ['asc', 'desc'] as const
export type NftInventoryOrder = (typeof NFT_INVENTORY_ORDERS)[number]

export const NFT_INVENTORY_VIEWS = ['grid', 'list'] as const
export type NftInventoryView = (typeof NFT_INVENTORY_VIEWS)[number]

export const nftInventoryViewFilter = {
    view: parseAsStringLiteral(NFT_INVENTORY_VIEWS).withDefault('grid'),
}

// highest token ID first unless the url asks for ascending order
export const nftInventoryFilters = {
    ...searchFilter,
    order: parseAsStringLiteral(NFT_INVENTORY_ORDERS).withDefault('desc'),
    ...nftInventoryViewFilter,
}

export const loadNftInventoryFilters = createLoader(nftInventoryFilters)

export const APPROVALS_VIEWS = ['approvals', 'history'] as const
export type ApprovalsView = (typeof APPROVALS_VIEWS)[number]

// current approvals unless the url asks for history, with optional token and
// spender filters carrying drill-down links from the current list
export const approvalsFilters = {
    view: parseAsStringLiteral(APPROVALS_VIEWS).withDefault('approvals'),
    token: parseAsString.withDefault(''),
    spender: parseAsString.withDefault(''),
}

export const loadApprovalsFilters = createLoader(approvalsFilters)

export const TOOLS_TABS = ['address', 'decode', 'verify'] as const
export type ToolsTab = (typeof TOOLS_TABS)[number]

export const toolsFilters = {
    tab: parseAsStringLiteral(TOOLS_TABS),
    hex: parseAsString.withDefault(''),
    q: parseAsString.withDefault(''),
}

export const loadToolsFilters = createLoader(toolsFilters)
export const toolsFiltersUrl = createSerializer(toolsFilters)

export const VESTING_ORDERS = ['asc', 'desc'] as const
export type VestingOrder = (typeof VESTING_ORDERS)[number]

export const vestingFilters = {
    ...searchFilter,
    order: parseAsStringLiteral(VESTING_ORDERS).withDefault('desc'),
}

export const loadVestingFilters = createLoader(vestingFilters)
export const vestingFiltersUrl = createSerializer(vestingFilters)

// strips leading # and thousand commas so pasted heights like #187,929 match
export function parseBlockFilter(raw: string): {height: number | null; invalid: boolean} {
    const trimmed = raw.trim()
    if (!trimmed) return {height: null, invalid: false}
    const clean = trimmed.replace(/^#/, '').replace(/[\s,]/g, '')
    if (!/^\d+$/.test(clean)) return {height: null, invalid: true}
    const height = Number(clean)
    if (!Number.isSafeInteger(height) || height > PG_INT_MAX) return {height: null, invalid: true}
    return {height, invalid: false}
}
