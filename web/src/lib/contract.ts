import {chainProps} from '@/lib/chain'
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
    files: CodeFile[]
    creation: {id: string; input: string} | null
    constructorArgs: DecodedConstructorArgs | null
    readFunctions: ReadFunction[]
    readErrors: ReadAbiError[]
    proxyRead: ProxyReadData | null
    rpcUrl: string | null
}

const LANG: Record<string, string> = {Solidity: 'solidity', Vyper: 'vyper'}

// the compiled contract's own file leads, the ABI closes
function codeFiles(c: SourcifyContract) {
    const lang = LANG[c.compilation.language] ?? 'text'
    const name = c.compilation.fullyQualifiedName
    const target = name.slice(0, name.lastIndexOf(':'))
    const paths = [target, ...Object.keys(c.sources).filter(path => path !== target)]
    const files = paths.map(path => codeFile(path, c.sources[path].content, lang))
    if (c.abi) files.push(codeFile('ABI', JSON.stringify(c.abi, null, 2), 'json'))
    return Promise.all(files)
}

// shiki numbers the empty line after a closing newline, an editor doesn't
async function codeFile(title: string, code: string, lang: string): Promise<CodeFile> {
    const shown = code.endsWith('\n') ? code.slice(0, -1) : code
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
    const [files, proxyRead] = await Promise.all([
        lookup.status === 'verified' ? codeFiles(lookup.contract) : Promise.resolve([]),
        resolveProxyRead(evmChainId, proxyImpls),
    ])
    const rawConstructorArgs =
        lookup.status === 'verified' ? lookup.contract.creationBytecode?.transformationValues?.constructorArguments : null
    const constructorArgs = decodeConstructorArgs(ownAbi, rawConstructorArgs)
    const rpcUrl = process.env.PUBLIC_RPC_URL?.trim() || null
    return {
        chainId: evmChainId,
        lookup,
        files,
        creation,
        constructorArgs,
        readFunctions: extractReadFunctions(ownAbi),
        readErrors: extractAbiErrors(ownAbi),
        proxyRead,
        rpcUrl,
    }
}
