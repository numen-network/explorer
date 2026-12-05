import type {StoryObj} from '@storybook/nextjs-vite'
import {CONFIG, type TokenProfile, type WellKnown} from '@/lib/config'

export interface NetworkConfigOverride {
    chainId?: number
    tokens?: Record<string, TokenProfile>
    accounts?: Record<string, WellKnown>
}

let restore: (() => void) | null = null

export function restoreNetworkConfig() {
    if (!restore) return
    const fn = restore
    restore = null
    fn()
}

function applyNetworkConfig({chainId = 32026, tokens = {}, accounts = {}}: NetworkConfigOverride) {
    const net = CONFIG.networks[chainId]
    if (!net) return
    const prevTokens: [string, TokenProfile | undefined][] = []
    const prevAccounts: [string, WellKnown | undefined][] = []
    for (const [raw, profile] of Object.entries(tokens)) {
        const key = raw.toLowerCase()
        prevTokens.push([key, net.tokens[key]])
        net.tokens[key] = profile
    }
    for (const [raw, info] of Object.entries(accounts)) {
        const key = raw.toLowerCase()
        prevAccounts.push([key, net.accounts[key]])
        net.accounts[key] = info
    }
    restore = () => {
        for (const [key, prev] of prevTokens) {
            if (prev === undefined) delete net.tokens[key]
            else net.tokens[key] = prev
        }
        for (const [key, prev] of prevAccounts) {
            if (prev === undefined) delete net.accounts[key]
            else net.accounts[key] = prev
        }
    }
}

export const networkConfigLoader = ({parameters}: {parameters: Record<string, unknown>}) => {
    restoreNetworkConfig()
    if (parameters.networkConfig) applyNetworkConfig(parameters.networkConfig as NetworkConfigOverride)
    return {}
}

export function withNetworkConfig<T extends StoryObj>(story: T, config: NetworkConfigOverride): T {
    return {...story, parameters: {...story.parameters, networkConfig: config}}
}
