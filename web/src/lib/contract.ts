import {chainProps} from '@/lib/chain'
import {extractSpdxLicense, trimClosingNewline} from '@/lib/codeNav'
import {decodeConstructorArgs} from '@/lib/evmAbi'
import type {DecodedConstructorArgs} from '@/lib/evmCallData'
import {extractAbiErrors, extractReadFunctions, type ReadAbiError, type ReadFunction} from '@/lib/evmRead'
import {contractCreation} from '@/lib/gql'
import {highlight} from '@/lib/highlight'
import {sourcifyContract, sourcifyOwnAbi, type SourcifyContract, type SourcifyLookup} from '@/lib/sourcify'

export interface CodeFile {
    title: string
    code: string
    html: string
    lines: number
}

export interface ProxyReadData {
    implementations: string[]
    functions: ReadFunction[]
    errors: ReadAbiError[]
    verified: boolean
}

export interface ContractData {
    chainId: number
    lookup: SourcifyLookup
    license: string | null
    sources: CodeFile[]
    abi: CodeFile | null
    creation: {id: string; input: string} | null
    constructorArgs: DecodedConstructorArgs | null
    readFunctions: ReadFunction[]
    readErrors: ReadAbiError[]
    proxyRead: ProxyReadData | null
    rpcUrl: string | null
}

const LANG: Record<string, string> = {Solidity: 'solidity', Vyper: 'vyper'}

function targetSourcePath(c: SourcifyContract): string {
    const name = c.compilation.fullyQualifiedName
    const colon = name.lastIndexOf(':')
    return colon > 0 ? name.slice(0, colon) : name
}

function fileLicense(c: SourcifyContract, path: string, content: string): string | null {
    return c.metadata?.sources?.[path]?.license?.trim() || extractSpdxLicense(content) || null
}

// the compiled contract's own file leads
async function codeFiles(c: SourcifyContract): Promise<{sources: CodeFile[]; abi: CodeFile | null; license: string | null}> {
    const lang = LANG[c.compilation.language] ?? 'text'
    const target = targetSourcePath(c)
    const keys = Object.keys(c.sources)
    const paths = target in c.sources ? [target, ...keys.filter(path => path !== target)] : keys
    const [sources, abi] = await Promise.all([
        Promise.all(paths.map(path => codeFile(path, c.sources[path].content, lang))),
        c.abi ? codeFile('Contract ABI', JSON.stringify(c.abi, null, 2), 'json') : Promise.resolve(null),
    ])
    const license =
        (target in c.sources ? fileLicense(c, target, c.sources[target].content) : null) ??
        (paths[0] ? fileLicense(c, paths[0], c.sources[paths[0]].content) : null)
    return {sources, abi, license}
}

// shiki numbers the empty line after a closing newline, an editor doesn't
async function codeFile(title: string, code: string, lang: string): Promise<CodeFile> {
    const shown = trimClosingNewline(code)
    return {title, code, html: await highlight(shown, lang), lines: shown.split('\n').length}
}

async function resolveProxyRead(chainId: number, implementations: string[]): Promise<ProxyReadData | null> {
    if (implementations.length === 0) return null
    const abis = await Promise.all(implementations.map(addr => sourcifyOwnAbi(chainId, addr)))
    const merged: unknown[] = []
    for (const abi of abis) if (abi) merged.push(...abi)
    return {
        implementations,
        functions: extractReadFunctions(merged),
        errors: extractAbiErrors(merged),
        verified: abis.some(a => a != null),
    }
}

function uniqueLower(addresses: readonly string[]): string[] {
    return [...new Set(addresses.map(a => a.toLowerCase()))]
}

export async function contractData(address: string, fallbackImplementations: readonly string[] = []): Promise<ContractData> {
    const {evmChainId} = await chainProps()
    const [lookup, creation] = await Promise.all([sourcifyContract(evmChainId, address), contractCreation(address)])
    const ownAbi = lookup.status === 'verified' ? lookup.contract.abi : null
    const proxyImpls =
        lookup.status === 'verified' && lookup.contract.proxyResolution?.isProxy && lookup.contract.proxyResolution.implementations.length > 0
            ? uniqueLower(lookup.contract.proxyResolution.implementations.map(i => i.address))
            : uniqueLower(fallbackImplementations)
    const [code, proxyRead] = await Promise.all([
        lookup.status === 'verified' ? codeFiles(lookup.contract) : Promise.resolve({sources: [], abi: null, license: null}),
        resolveProxyRead(evmChainId, proxyImpls),
    ])
    const rawConstructorArgs =
        lookup.status === 'verified' ? lookup.contract.creationBytecode?.transformationValues?.constructorArguments : null
    const constructorArgs = decodeConstructorArgs(ownAbi, rawConstructorArgs)
    const rpcUrl = process.env.PUBLIC_RPC_URL?.trim() || null
    return {
        chainId: evmChainId,
        lookup,
        license: code.license,
        sources: code.sources,
        abi: code.abi,
        creation,
        constructorArgs,
        readFunctions: extractReadFunctions(ownAbi),
        readErrors: extractAbiErrors(ownAbi),
        proxyRead,
        rpcUrl,
    }
}
