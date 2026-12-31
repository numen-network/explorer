import {tokenAssets} from './assets'
import {isH256, isRevivePaddedAccount, reviveEvmAddress} from './evm'
import {ss58TryDecode} from './ss58'
import type {TokenProfile} from './tokenProfile'

export type {TokenLinkKey, TokenLinks, TokenProfile} from './tokenProfile'

export interface WellKnown {
    label: string
    emoji?: string
    tone?: 'primary' | 'warn'
    alias?: {label: string; emoji?: string}
    project?: string
    website?: string
    description?: string
}

export interface ExternalRef {
    label: string
    address: string
    href: string
}

export interface UniswapConfig {
    network: string
    token: string
}

interface Network {
    // genesis carries no timestamp, this is when the network launched
    genesisTime?: string
    // Native account IDs and EVM addresses in lowercase hex
    accounts: Record<string, WellKnown>
    // official contracts on other chains linked from Network info
    external?: ExternalRef[]
    // wrapped token on another chain whose Uniswap pools the home chart tracks
    uniswap?: UniswapConfig
}

const BRIDGE = '\u{1F309}'
const HYPERLANE = {emoji: BRIDGE, project: 'Hyperlane', website: 'https://hyperlane.xyz'} as const
const MONEY_BAG = '\u{1F4B0}'

function externalRef(label: string, address: string, baseUrl: string): ExternalRef {
    return {label, address, href: baseUrl + address}
}

const BASE = {
    numn: externalRef('Base NUMN', '0xC947c4c1AA52D1651CeE45d63C7f08aAa140aDF3', 'https://basescan.org/token/'),
    uniswapV3: externalRef('Base Uniswap v3', '0x5602e17D192CD9ec52B839C1f8A32f29f55Ee4b1', 'https://app.uniswap.org/explore/pools/base/'),
}

export const CONFIG = {
    socials: {
        github: 'https://github.com/numen-network/explorer',
        discord: 'https://discord.gg/ajPKdvrvJK',
        x: 'https://x.com/NumenOnchain',
        telegram: 'https://t.me/numen_network',
        bitcointalk: 'https://bitcointalk.org/index.php?action=profile;u=3763959',
        youtube: 'https://www.youtube.com/@numen_network',
    },
    networks: {
        32026: {
            genesisTime: '2026-09-14T01:00:00Z',
            accounts: {
                '0x6d6f646c70792f74727372790000000000000000000000000000000000000000': {emoji: '\u{1F3DB}\u{FE0F}', label: 'Treasury'},
                '0xd23460fba7462ff9493b18c9974274af46e6c23ac219cfb0f38930b36275576a': {emoji: '\u{1F511}', label: 'Prime', tone: 'warn'},
                '0x6d6f646c70792f766c626e640000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Bond Escrow'},
                '0x6d6f646c70792f766c706f740000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Reward Pot'},
                '0xe02f0d696b3b9eecad3e7bf0e651a7c4d8ec8925a8ae9662a268655d1da26546': {emoji: '\u{1FAAA}', label: 'Automated Registrar'},
                '0x0cd52bf83734f86bf3c1e74b702a816001299e96': {...HYPERLANE, label: 'Hyperlane Bridge'},
                '0x31122dee12ef19c33ab9a6e6cfb5d505b83ed362': {...HYPERLANE, label: 'Hyperlane Fee'},
                '0x945e0ed8322dee37052ef17f6ec81648e6f5e832': {...HYPERLANE, label: 'Hyperlane Mailbox'},
                '0x35e3d979512ed11e348defdb0416b9e2c9fa5272': {...HYPERLANE, label: 'Hyperlane Hook'},
                '0xc947c4c1aa52d1651cee45d63c7f08aaa140adf3': {...HYPERLANE, label: 'Hyperlane ISM Factory'},
                '0x08e76c2f0a77c33afb6e10cf4b4a44068692f625': {...HYPERLANE, label: 'Hyperlane Validator Announce'},
                '0xb0522c7e321052df12851b366232d9a2040a61ae': {...HYPERLANE, label: 'Hyperlane Interchain Account Router'},
                '0xdb9fd7bfca95d5c18c3a776d98a36bc7fac52311': {...HYPERLANE, label: 'Hyperlane Bridge ISM'},
                '0x9c65078a24adbb43c444f66086e32cf43f3b8466': {...HYPERLANE, label: 'Hyperlane Mailbox Default ISM'},
                '0xdc6739e79a380a7ec7cb5455560b297ca409a392': {...HYPERLANE, label: 'Hyperlane Bridge Proxy Admin'},
                '0xed4c022a8dd39ae7c1d3dc668879dad029912687': {...HYPERLANE, label: 'Hyperlane Mailbox Proxy Admin'},
                '0xbad381da5860a024d4160590273e7c6df49cf8ff': {...HYPERLANE, label: 'Hyperlane Bridge Implementation'},
                '0x7528526b462dbbb28a51fcbe9082babdef8243a6': {...HYPERLANE, label: 'Hyperlane Mailbox Implementation'},
                '0x093d51057d5f5776f4651befad7038ea4e90bb37': {...HYPERLANE, label: 'Hyperlane Quoted Calls'},
                '0x6816e79601f6e8baf7055b6b34d480aa34fce97a': {...HYPERLANE, label: 'Hyperlane Domain Routing ISM Factory'},
                '0x769d423d869b70de443ffba95ca21d7dd00ea41f': {...HYPERLANE, label: 'Hyperlane Relayer'},
                '0xadc527c355f37a8c8bf93e942657d955e610b112': {...HYPERLANE, label: 'Hyperlane Validator'},
                '0xc72c05f9a8605f69a05c4f88c386454fc9522778': {...HYPERLANE, label: 'Hyperlane Deployer'},
            },
            external: Object.values(BASE),
            uniswap: {network: 'base', token: BASE.numn.address},
        },
        320261: {
            accounts: {
                '0x6d6f646c70792f74727372790000000000000000000000000000000000000000': {emoji: '\u{1F3DB}\u{FE0F}', label: 'Treasury'},
                '0xd23460fba7462ff9493b18c9974274af46e6c23ac219cfb0f38930b36275576a': {emoji: '\u{1F511}', label: 'Prime', tone: 'warn'},
                '0x6d6f646c70792f766c626e640000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Bond Escrow'},
                '0x6d6f646c70792f766c706f740000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Reward Pot'},
                '0xe02f0d696b3b9eecad3e7bf0e651a7c4d8ec8925a8ae9662a268655d1da26546': {emoji: '\u{1FAAA}', label: 'Automated Registrar'},
            },
        },
        320262: {
            accounts: {
                '0x6d6f646c70792f74727372790000000000000000000000000000000000000000': {emoji: '\u{1F3DB}\u{FE0F}', label: 'Treasury'},
                '0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d': {
                    emoji: '\u{1F511}', label: 'Prime', tone: 'warn',
                    alias: {emoji: '\u{1FAAA}', label: 'Automated Registrar'},
                },
                '0x6d6f646c70792f766c626e640000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Bond Escrow'},
                '0x6d6f646c70792f766c706f740000000000000000000000000000000000000000': {emoji: MONEY_BAG, label: 'Validator Reward Pot'},
            },
        },
        8453: {
            accounts: Object.fromEntries(Object.values(BASE).map(ref => [ref.address.toLowerCase(), ref])),
        },
    } as Record<number, Network>,
}

const mappedAccounts = new Map<string, WellKnown>()
for (const [chainId, {accounts}] of Object.entries(CONFIG.networks)) {
    for (const [address, info] of Object.entries(accounts)) {
        if (isH256(address)) mappedAccounts.set(`${chainId}:${reviveEvmAddress(address)}`, info)
    }
}

/** Resolves an SS58 address, native account ID or EVM address on the given network. */
export function wellKnownAccount(id: string, evmChainId: number): WellKnown | null {
    const hex = (id.startsWith('0x') ? id : ss58TryDecode(id))?.toLowerCase()
    if (!hex) return null
    const key = isRevivePaddedAccount(hex) ? hex.slice(0, 42) : hex
    return CONFIG.networks[evmChainId]?.accounts[key] ?? mappedAccounts.get(`${evmChainId}:${key}`) ?? null
}

export function tokenProfile(addr: string, evmChainId: number): TokenProfile | null {
    return tokenAssets(evmChainId)[addr.toLowerCase()] ?? null
}

export function tokenIcon(addr: string, evmChainId: number): string | undefined {
    return tokenProfile(addr, evmChainId)?.logo
}

export function uniswapConfig(evmChainId: number): UniswapConfig | null {
    return CONFIG.networks[evmChainId]?.uniswap ?? null
}

// a timestamp the index holds, or for genesis the network's genesis time
export function datedOrGenesis(timestamp: string | null, height: number, evmChainId: number): string | null {
    return timestamp ?? (height === 0 ? (CONFIG.networks[evmChainId]?.genesisTime ?? null) : null)
}
