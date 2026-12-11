import type {StoryObj} from '@storybook/nextjs-vite'
import {bytesToHex} from '@noble/hashes/utils.js'
import {http, HttpResponse, type RequestHandler} from 'msw'
import {headUnder, PEOPLE} from '../../../../mock/fixtures.js'
import {pageStory} from '../../../.storybook/page'
import {runtimeAt} from '@/lib/runtime'
import {DECODE_MODES, type DecodeMode, type DecodeRequest} from '@/lib/toolsDecode'
import {decodeHexPayload} from '@/lib/toolsDecodeServer'

export const VERIFY_MSG = 'Verify ownership of my Numen account'

export const SR25519_VEC = {
    ss58: 'nu7SVAyQhPoGBJfFg7di66oYTV2KVBBeCw3Gt9qTRE2zpSUyb',
    genericSs58: '5GrwvaEF5zXb26Fz9rcQpDWS57CtERHpNehXCPcNoHGKutQY',
    accountId: '0xd43593c715fdd31c61141abd04a99fd6822c8558854ccde39a5684e7a56da27d',
    wrappedSig: '0x34e1e292dd048ef8cedd82a256db87c2086c4785e438ac0c59d606711409b01ceda172b7dcac9b6df6991bad52da95a55dea11c647c6ed06337d98f37d010f84',
    rawSig: '0x2c656d0c423b0f5adc145a0468294f7ba161e48d792d495c59e12167d578557f544c1b6bf2540bd85752b4a303c43c3e1e7fbd3fed5da6866764515929b2a38c',
}

export const ED25519_VEC = {
    ss58: 'nu5jh2oPwypphVocpinff77NDCqUiP2JwVsh9bHHahU6dypoq',
    accountId: '0x88dc3417d5058ec4b4503e0c12ea1a0a89be200fe98922423d4334014fa6b0ee',
    wrappedSig: '0x89190c74f688471f3eae7b77ad0bcb73d395a57c9a270151877f3a5f31b291b545ae7c513012e0b35381b58cb07fcf08ab9457c0c7d804a7fef49c3f5904ed06',
}

export const ECDSA_VEC = {
    ss58: 'nu2gjGxGKpQiVCrpbJF2fcVppCM41uSEQJ7RDHevu8fLtbpuS',
    accountId: '0x01e552298e47454041ea31273b4b630c64c104e4514aa3643490b8aaca9cf8ed',
    publicKey: '0x020a1091341fe5664bfa1782d5e04779689068c916b04cb365ec3153755684d9a1',
    wrappedSig: '0x105f4159a4e8298600663583724bc468ee377f872727fe343aa0224389e97a477541a208a39f5b6ca3e52f59baa62e87c7490eae74988755ec4609ea502a8de800',
}

export const EVM_VEC = {
    address: '0x5bFb64f69E0950f676C4b935Fe1D9603eC1d35E9',
    publicKey: '0x04a60bf54d66c5165cf75ee110e5fcec4c1c406e7a4126386d32f999adddab0f6d43bbdd301aaef013dd426f9c4df96018bdd1c3b1ae0685df83b4cbc299a912f9',
    sig: '0xf81caf8545ad500c181dbe5e04ff55107ec1b38693bf5122813cd41f03521626137a91b33873fd8477e681287ccbf5b026c3dee2d2ad8aedaa5ef19fb88527ae1c',
    legacySig: '0xf81caf8545ad500c181dbe5e04ff55107ec1b38693bf5122813cd41f03521626137a91b33873fd8477e681287ccbf5b026c3dee2d2ad8aedaa5ef19fb88527ae01',
    otherAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
}

export const REVIVE_PADDED_ID = `${EVM_VEC.address.toLowerCase()}${'ee'.repeat(12)}`

const REMARK_CALL = {__kind: 'System', value: {__kind: 'remark', remark: '0x68656c6c6f'}}
const BATCH_CALL = {
    __kind: 'Utility',
    value: {
        __kind: 'batch_all',
        calls: [
            REMARK_CALL,
            {
                __kind: 'Balances',
                value: {
                    __kind: 'transfer_keep_alive',
                    dest: {__kind: 'Id', value: PEOPLE[1].id},
                    value: 1_500_000_000_000_000_000n,
                },
            },
        ],
    },
}

export function sampleSignedExtrinsicHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    const bytes = rt.encodeExtrinsic({
        version: 4,
        signature: {
            address: {__kind: 'Id', value: PEOPLE[0].id},
            signature: {__kind: 'Sr25519', value: `0x${'22'.repeat(64)}`},
            signedExtensions: {
                checkMortality: {__kind: 'Mortal5', value: 1},
                checkNonce: 42,
                chargeTransactionPayment: 1_000_000_000_000_000n,
                checkMetadataHash: {mode: {__kind: 'Disabled'}},
            },
        },
        call: REMARK_CALL,
    })
    return `0x${bytesToHex(bytes)}`
}

export function sampleBareExtrinsicHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    const bytes = rt.encodeExtrinsic({version: 4, call: REMARK_CALL})
    return `0x${bytesToHex(bytes)}`
}

export function sampleLargeBareExtrinsicHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    const call = {__kind: 'System', value: {__kind: 'remark', remark: `0x${'68656c6c6f20'.repeat(700)}`}}
    const bytes = rt.encodeExtrinsic({version: 4, call})
    return `0x${bytesToHex(bytes)}`
}

export function sampleEvmSignedExtrinsicHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    const bytes = rt.encodeExtrinsic({
        version: 4,
        signature: {
            address: {__kind: 'Address20', value: EVM_VEC.address.toLowerCase()},
            signature: {__kind: 'Ecdsa', value: `0x${'33'.repeat(65)}`},
            signedExtensions: {
                checkMortality: {__kind: 'Immortal'},
                checkNonce: 7,
                chargeTransactionPayment: 0n,
                checkMetadataHash: {mode: {__kind: 'Enabled'}},
            },
        },
        call: REMARK_CALL,
    })
    return `0x${bytesToHex(bytes)}`
}

export function sampleRawSignerExtrinsicHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    const bytes = rt.encodeExtrinsic({
        version: 4,
        signature: {
            address: {__kind: 'Raw', value: '0xdeadbeef'},
            signature: {__kind: 'Ed25519', value: `0x${'44'.repeat(64)}`},
            signedExtensions: {
                checkMortality: {__kind: 'Immortal'},
                checkNonce: 0,
                chargeTransactionPayment: 0n,
                checkMetadataHash: {mode: {__kind: 'Disabled'}},
            },
        },
        call: REMARK_CALL,
    })
    return `0x${bytesToHex(bytes)}`
}

export function sampleBatchCallHex(specVersion = 10200): string {
    const rt = runtimeAt(specVersion)!
    return `0x${bytesToHex(rt.encodeCall(BATCH_CALL as never))}`
}

export const decodeHandler = http.post('/api/tools/decode', async ({request}) => {
    const body = (await request.json()) as DecodeRequest
    const mode: DecodeMode = body.mode && (DECODE_MODES as readonly string[]).includes(body.mode) ? body.mode : 'auto'
    const spec = typeof body.specVersion === 'number' ? body.specVersion : null
    const result = await decodeHexPayload(body.hex ?? '', mode, spec)
    return HttpResponse.json(result, {status: result.ok ? 200 : 400})
})

export function toolsStory({
    specVersion = 10200,
    searchParams = {},
    msw = [decodeHandler],
}: {
    specVersion?: number
    searchParams?: Record<string, string>
    msw?: RequestHandler[]
} = {}): StoryObj {
    return pageStory(
        {
            ...headUnder(specVersion),
            accounts: PEOPLE,
        },
        {
            searchParams,
            msw,
        }
    )
}
