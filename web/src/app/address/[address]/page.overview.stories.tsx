import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {parseAbi, toFunctionSelector} from 'viem'
import {account, chainInfo, rows} from '../../../../../mock/fixtures.js'
import {bytecode, calldata, contractCallerDayRows, contractDayRows, evmAddress, evmTx, exit, EXIT, holding, nftCollection, NUMN, pair, REVIVE_SPEC, SELECTOR, token, units, WTMR, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectDotsBetweenFacts, expectNoHangingDots, expectTimesFit} from '../../../../.storybook/fit'
import {fourbyte} from '../../../../.storybook/fourbyte'
import {withNetworkConfig} from '../../../../.storybook/networkConfig'
import {pageMeta} from '../../../../.storybook/page'
import {sourcify, sourcifyUnverified} from '../../../../.storybook/sourcify'
import {evmMappedAccount} from '@/lib/evm'
import {shortHash} from '@/lib/format'
import {ss58Encode} from '@/lib/ss58'
import {OFFICIAL_WEBSITE_TIP, PROJECT_WEBSITE_TIP, PUBLIC_NAME_TIP} from '@/lib/tokenProfile'
import EvmAddressPage from './page'
import {addressPage, alice, bob, contract, deploy, factoryBuilt} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/EVM Address/Overview', ...pageMeta(EvmAddressPage)}

const overviewCard = (root: HTMLElement) => within(root).getByText('Overview', {selector: 'div'}).closest<HTMLElement>('[data-slot=card]')!
const overviewValue = (root: HTMLElement, label: string) => within(overviewCard(root)).getByText(label, {selector: 'div'}).nextElementSibling as HTMLElement
const mapping = (root: HTMLElement) => within(root).getByText('Mapped substrate account').parentElement!.textContent

const FIXED_DEPLOY_TS = '2026-09-20T08:35:06.000Z'
const FIXED_FIRST_TS = '2026-09-29T20:55:45.000Z'
const FIXED_LAST_TS = '2026-12-01T17:46:54.000Z'
const BRIDGE_EVM = '0x0cd52bf83734f86bf3c1e74b702a816001299e96'
const BRIDGE_DEPLOYER = '0xc72c05f9a8605f69a05c4f88c386454fc9522778'

// active EOA with indexed 0xEE-padded Revive mapping, dust full-precision balance, token holdings link, and activity timestamps
export const EoaActive: StoryObj = {
    ...addressPage(alice, {
        txs: rows(3, (h: number, i: number) => evmTx(h, i, {from: alice, to: bob, value: units(i + 1, 18)})),
        holdings: [holding(WTMR, units(120, 1)), holding(token(0), units(50, 6))],
        mapped: [{id: alice + 'ee'.repeat(12), balance: '29509070000001'}],
        evmAddress: {id: alice, txCount: 3, firstSeenBlock: 138_030, lastActiveBlock: 681_335, isContract: false, creator: null, deployTx: null},
        blockTimes: {138_030: FIXED_FIRST_TS, 681_335: FIXED_LAST_TS},
        specVersion: REVIVE_SPEC,
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        await expect(canvas.getByRole('heading', {level: 1})).toHaveTextContent('EVM address')
        expect(canvas.queryByText('Numen only')).toBeNull()
        expect(mapping(canvasElement)).toBe(`Mapped substrate account${ss58Encode(alice + 'ee'.repeat(12), chainInfo.ss58)}both ways, balances live there`)
        expect(within(canvas.getByText(alice).parentElement!).queryByText('SC')).toBeNull()
        const card = overviewCard(canvasElement)
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('0.000029509070000001 NUMN')
        expect(overviewValue(canvasElement, 'Transactions').textContent).toBe('3')
        const tokensLink = within(overviewValue(canvasElement, 'Tokens')).getByRole('link', {name: /2 tokens/})
        expect(tokensLink).toHaveAttribute('href', `/address/${alice}?tab=holdings`)
        expect(within(card).queryByText('Deployment Information')).toBeNull()
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('#138,030')
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('2026-09-29 20:55:45 (UTC)')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toContain('#681,335')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toContain('2026-12-01 17:46:54 (UTC)')
        expect(within(card).queryByText('Active Days')).toBeNull()
        expect(canvasElement.querySelector('[data-slot="calling-overview"]')).toBeNull()
        expectTimesFit(card)
        await userEvent.hover(canvas.getByLabelText('The number of transactions related to this address, including transactions initiated, received, or created by it.'))
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('including transactions initiated, received, or created by it.')
    }),
}

// an EOA that only received tokens has a First Seen block, singular token label, and no Latest Activity
export const EoaReceiveOnly: StoryObj = {
    ...addressPage(bob, {
        holdings: [holding(WTMR, units(5, 1))],
        evmAddress: {id: bob, txCount: 0, firstSeenBlock: 143_549, lastActiveBlock: null},
        blockTimes: {143_549: FIXED_FIRST_TS},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('0 NUMN')
        expect(overviewValue(canvasElement, 'Transactions').textContent).toBe('0')
        expect(within(overviewValue(canvasElement, 'Tokens')).getByRole('link', {name: /1 token/})).toHaveAttribute('href', `/address/${bob}?tab=holdings`)
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('#143,549')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toBe('—')
    }),
}

// a valid Frontier H160 never seen on chain shows zero counts, dashes for activity, and one-way mapping
export const EoaUnseen: StoryObj = {
    ...addressPage(alice),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(mapping(canvasElement)).toContain('one way, balances live there')
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('0 NUMN')
        expect(overviewValue(canvasElement, 'Transactions').textContent).toBe('0')
        expect(overviewValue(canvasElement, 'Tokens').textContent).toBe('0')
        expect(overviewValue(canvasElement, 'First Seen').textContent).toBe('—')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toBe('—')
    }),
}

// under Frontier an account funded before ever sending a tx has no evmAddress index yet, so balance reads from its blake2 fallback
export const FrontierBalanceFromFallback: StoryObj = {
    ...addressPage(alice, {
        fallback: {id: evmMappedAccount(alice, false), balance: '125000000000000000000'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('125 NUMN')
    }),
}

// deployed contract shows Deployment Information, deduplicates matching First Seen, and reads Latest Activity from Contract.lastCallBlock
export const ContractDeployed: StoryObj = {
    ...addressPage(contract, {
        txs: [...rows(4, (h: number, i: number) => evmTx(h, i, {from: evmAddress(i), to: contract, input: calldata(SELECTOR.withdraw), gasLimit: '50000', gasUsed: '29870', ...exit(i === 2 ? EXIT.reverted : EXIT.returned)})), deploy],
        created: [deploy],
        contractInfo: {
            id: contract,
            deployer: alice,
            deployBlock: deploy.block.height,
            deployTimestamp: FIXED_DEPLOY_TS,
            deployTx: {id: deploy.id},
            activeDays: 42,
            lastCallBlock: 999_990,
            lastCallTimestamp: FIXED_LAST_TS,
        },
        evmAddress: {id: contract, txCount: 5, firstSeenBlock: deploy.block.height, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: deploy.id, block: {height: deploy.block.height}}},
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const scMark = within(canvas.getByText(contract).parentElement!).getByText('SC')
        await expect(scMark).toBeVisible()
        await userEvent.hover(scMark)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Smart contract account')
        await userEvent.unhover(scMark)
        const card = overviewCard(canvasElement)
        const dep = overviewValue(canvasElement, 'Deployment Information')
        expect(within(dep).getByRole('link', {name: shortHash(alice)})).toHaveAttribute('href', `/address/${alice}`)
        expect(within(dep).getByRole('link', {name: '#900,000'})).toHaveAttribute('href', '/block/900000')
        expect(dep.textContent).toContain('2026-09-20 08:35:06 (UTC)')
        const txLink = within(dep).getByRole('link', {name: 'Transaction Details'})
        expect(txLink).toHaveAttribute('href', `/tx/${deploy.id}`)
        expect(within(card).queryByText('First Seen')).toBeNull()
        expect(overviewValue(canvasElement, 'Active Days').textContent).toBe('42')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toContain('#999,990')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toContain('2026-12-01 17:46:54 (UTC)')
        expectDotsBetweenFacts(dep)
        expectNoHangingDots(dep)
        expectTimesFit(card)
        await userEvent.hover(txLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(deploy.id)
    }),
}

// well-known bridge contract with well-known deployer and full-precision large balance
export const WellKnownBridgeContract: StoryObj = {
    ...addressPage(BRIDGE_EVM, {
        txs: [deploy],
        created: [deploy],
        contractInfo: {
            id: BRIDGE_EVM,
            deployer: BRIDGE_DEPLOYER,
            deployBlock: 637_180,
            deployTimestamp: FIXED_DEPLOY_TS,
            deployTx: {id: deploy.id},
            lastCallBlock: 696_237,
            lastCallTimestamp: FIXED_LAST_TS,
        },
        mapped: [{id: BRIDGE_EVM + 'ee'.repeat(12), balance: '6940536307730914544655083'}],
        evmAddress: {id: BRIDGE_EVM, txCount: 1, firstSeenBlock: 637_180, lastActiveBlock: null, isContract: true, creator: BRIDGE_DEPLOYER, deployTx: {id: deploy.id, block: {height: 637_180}}},
        specVersion: REVIVE_SPEC,
    }),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Hyperlane Bridge')).toBeVisible()
        const projectLink = header.getByRole('link', {name: /Hyperlane/})
        expect(projectLink).toHaveAttribute('href', 'https://hyperlane.xyz/')
        await userEvent.hover(projectLink)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent(PROJECT_WEBSITE_TIP)
        await userEvent.unhover(projectLink)
        await expect(header.getByText('Contract')).toBeVisible()
        expect(within(overviewCard(canvasElement)).queryByText('Official Website')).toBeNull()
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('6,940,536.307730914544655083 NUMN')
        expect(overviewValue(canvasElement, 'Deployment Information').textContent).toContain('Hyperlane Deployer')
    }),
}

const ROUTER_DESC = 'Automated market maker router for swaps and liquidity routing on Numen.'

// non-emoji well-known contract with Public Name, project website badge, and description
export const KnownContractWithDescription: StoryObj = withNetworkConfig(
    {
        ...addressPage(contract, {
            created: [deploy],
            contractInfo: {
                id: contract,
                deployer: alice,
                deployBlock: deploy.block.height,
                deployTimestamp: FIXED_DEPLOY_TS,
                deployTx: {id: deploy.id},
                lastCallBlock: 999_990,
                lastCallTimestamp: FIXED_LAST_TS,
            },
            evmAddress: {id: contract, txCount: 5, firstSeenBlock: deploy.block.height, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: deploy.id, block: {height: deploy.block.height}}},
        }),
        play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
            const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
            const publicName = header.getByText('NumenDEX Router')
            await expect(publicName).toBeVisible()
            await userEvent.hover(publicName)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(PUBLIC_NAME_TIP)
            await userEvent.unhover(publicName)

            const projectLink = header.getByRole('link', {name: /NumenDEX/})
            expect(projectLink).toHaveAttribute('href', 'https://dex.numen-network.org/')
            await expect(canvas.getByText(ROUTER_DESC)).toBeVisible()
            expect(within(overviewCard(canvasElement)).queryByText('Official Website')).toBeNull()
        }),
    },
    {
        accounts: {
            [contract]: {
                label: 'NumenDEX Router',
                project: 'NumenDEX',
                website: 'https://dex.numen-network.org',
                description: ROUTER_DESC,
            },
        },
    }
)

// well-known contract with a project tag but no official website renders a plain badge
export const KnownContractProjectNoWebsite: StoryObj = withNetworkConfig(
    {
        ...addressPage(contract, {
            created: [deploy],
            contractInfo: {
                id: contract,
                deployer: alice,
                deployBlock: deploy.block.height,
                deployTimestamp: FIXED_DEPLOY_TS,
                deployTx: {id: deploy.id},
                lastCallBlock: 999_990,
                lastCallTimestamp: FIXED_LAST_TS,
            },
            evmAddress: {id: contract, txCount: 2, firstSeenBlock: deploy.block.height, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: deploy.id, block: {height: deploy.block.height}}},
        }),
        play: all(cardsFit, async ({canvas, canvasElement}) => {
            const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
            await expect(header.getByText('NumenDEX Factory')).toBeVisible()
            await expect(header.getByText('NumenDEX')).toBeVisible()
            expect(header.queryByRole('link', {name: /NumenDEX/})).toBeNull()
            expect(within(overviewCard(canvasElement)).queryByText('Official Website')).toBeNull()
        }),
    },
    {
        accounts: {
            [contract]: {
                label: 'NumenDEX Factory',
                project: 'NumenDEX',
            },
        },
    }
)

// well-known contract with an official website but no project tag surfaces Official Website in Overview
export const KnownContractWebsiteNoProject: StoryObj = withNetworkConfig(
    {
        ...addressPage(contract, {
            created: [deploy],
            contractInfo: {
                id: contract,
                deployer: alice,
                deployBlock: deploy.block.height,
                deployTimestamp: FIXED_DEPLOY_TS,
                deployTx: {id: deploy.id},
                lastCallBlock: 999_990,
                lastCallTimestamp: FIXED_LAST_TS,
            },
            evmAddress: {id: contract, txCount: 2, firstSeenBlock: deploy.block.height, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: deploy.id, block: {height: deploy.block.height}}},
        }),
        play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
            const siteVal = overviewValue(canvasElement, 'Official Website')
            const siteLink = within(siteVal).getByRole('link', {name: /www\.multicall3\.com/})
            expect(siteLink).toHaveAttribute('href', 'https://www.multicall3.com/')
            const siteTip = canvas.getByLabelText(OFFICIAL_WEBSITE_TIP)
            await userEvent.hover(siteTip)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(OFFICIAL_WEBSITE_TIP)
            await userEvent.unhover(siteTip)
        }),
    },
    {
        accounts: {
            [contract]: {
                label: 'Multicall3',
                website: 'https://www.multicall3.com',
            },
        },
    }
)

// factory-created contract under Frontier has deployBlock and timestamp without deployer or top-level deployTx
export const ContractFactoryBuilt: StoryObj = {
    ...addressPage(contract, {
        contractInfo: {
            id: contract,
            deployer: null,
            deployBlock: 109_452,
            deployTimestamp: FIXED_DEPLOY_TS,
            deployTx: null,
            lastCallBlock: null,
            lastCallTimestamp: null,
        },
        evmAddress: {id: contract, txCount: 1, firstSeenBlock: 109_452, lastActiveBlock: null, isContract: true, creator: null, deployTx: null},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = overviewCard(canvasElement)
        const dep = overviewValue(canvasElement, 'Deployment Information')
        expect(within(dep).getByRole('link', {name: '#109,452'})).toHaveAttribute('href', '/block/109452')
        expect(within(dep).queryByRole('link', {name: 'Transaction Details'})).toBeNull()
        expect(within(card).queryByText('First Seen')).toBeNull()
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toBe('—')
    }),
}

// factory-created silent contract with no Contract row, no token metadata and no logs, identified solely via EvmAddress.isContract
export const ContractByBytecodeOnly: StoryObj = {
    ...addressPage(contract, {
        evmAddress: {id: contract, txCount: 0, firstSeenBlock: 664_240, lastActiveBlock: null, isContract: true, creator: null, deployTx: null},
        blockTimes: {664_240: FIXED_FIRST_TS},
        specVersion: REVIVE_SPEC,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Contract')).toBeVisible()
        await expect(within(canvas.getByText(contract).parentElement!).getByText('SC')).toBeVisible()
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('#664,240')
        const nav = canvas.getByRole('navigation', {name: 'Address'})
        await expect(within(nav).getByRole('link', {name: 'Contract'})).toBeVisible()
        await expect(within(nav).getByRole('link', {name: /Events/})).toBeVisible()
    }),
}

// a CREATE2 address funded before deployment shows both Deployment Information and First Seen
export const ContractPreFunded: StoryObj = {
    ...addressPage(contract, {
        created: [deploy],
        contractInfo: {
            id: contract,
            deployer: alice,
            deployBlock: 900_000,
            deployTimestamp: FIXED_DEPLOY_TS,
            deployTx: {id: deploy.id},
            lastCallBlock: 999_990,
            lastCallTimestamp: FIXED_LAST_TS,
        },
        evmAddress: {id: contract, txCount: 2, firstSeenBlock: 850_000, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: deploy.id, block: {height: 900_000}}},
        blockTimes: {850_000: FIXED_FIRST_TS},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(overviewValue(canvasElement, 'Deployment Information').textContent).toContain('#900,000')
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('#850,000')
    }),
}

// precompile contract has no deployment metadata, so Deployment Information hides and First Seen takes over
export const ContractPrecompile: StoryObj = {
    ...addressPage(NUMN.address, {
        contractInfo: {
            id: NUMN.address,
            deployer: null,
            deployBlock: null,
            deployTimestamp: null,
            deployTx: null,
            lastCallBlock: 681_330,
            lastCallTimestamp: FIXED_LAST_TS,
        },
        evmAddress: {id: NUMN.address, txCount: 37, firstSeenBlock: 109_455, lastActiveBlock: null, isContract: true, creator: null, deployTx: null},
        blockTimes: {109_455: FIXED_FIRST_TS},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('NUMN (native)')).toBeVisible()
        await expect(header.getByText('Contract')).toBeVisible()
        const card = overviewCard(canvasElement)
        expect(within(card).queryByText('Deployment Information')).toBeNull()
        expect(overviewValue(canvasElement, 'First Seen').textContent).toContain('#109,455')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toContain('#681,330')
    }),
}

// the zero address carries the Zero Address label in its header
export const ZeroAddress: StoryObj = {
    ...addressPage(ZERO_ADDRESS, {
        evmAddress: {id: ZERO_ADDRESS, txCount: 0, firstSeenBlock: 109_455, lastActiveBlock: null},
        blockTimes: {109_455: FIXED_FIRST_TS},
    }),
    play: all(cardsFit, async ({canvas}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Zero Address')).toBeVisible()
        expect(header.queryByText('Contract')).toBeNull()
    }),
}

const wtmrDeploy = evmTx(WTMR.deployTx.block.height, 0, {from: alice, to: null, contractAddress: WTMR.id, input: bytecode(3_072), gasLimit: '3000000', gasUsed: '2100000', ...exit(EXIT.returned)})

export const TokenContract: StoryObj = {
    ...addressPage(WTMR.id, {
        txs: [...rows(3, (h: number, i: number) => evmTx(h, i, {from: evmAddress(i), to: WTMR.id, input: calldata(SELECTOR.transfer, bob, units(i + 1, 1)), gasLimit: '65000', gasUsed: '51234', ...exit(EXIT.returned)})), wtmrDeploy],
        created: [wtmrDeploy],
        asToken: WTMR,
        evmAddress: {id: WTMR.id, txCount: 4, firstSeenBlock: WTMR.deployTx.block.height, lastActiveBlock: null, isContract: true, creator: alice, deployTx: {id: wtmrDeploy.id, block: {height: WTMR.deployTx.block.height}}},
    }),
    play: all(cardsFit, async ({canvas}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Contract')).toBeVisible()
        const tokenLink = header.getByRole('link', {name: /Wrapped WTMR \(wWTMR\)/})
        expect(tokenLink).toHaveAttribute('href', `/token/${WTMR.id}`)
        expect(canvas.queryByText(/^LP /)).toBeNull()
    }),
}

const pool = pair(10, NUMN, {address: WTMR.id, symbol: 'wWTMR', decimals: WTMR.decimals})

// a pair names the two tokens it pools beside its token link
export const PairContract: StoryObj = {
    ...addressPage(pool.id, {txs: rows(2, (h: number, i: number) => evmTx(h, i, {from: evmAddress(i), to: pool.id, input: calldata(SELECTOR.transfer, bob, units(1, 18)), gasLimit: '65000', gasUsed: '48000', ...exit(EXIT.returned)})), asToken: pool}),
    play: async ({canvas}) => expect(canvas.getByText('LP NUMN/wWTMR')).toBeVisible(),
}

// a token contract without name or symbol falls back to Token with no symbol suffix
export const TokenContractNoMetadata: StoryObj = {
    ...addressPage(factoryBuilt.id, {
        txs: rows(2, (h: number, i: number) => evmTx(h, i, {from: evmAddress(i), to: factoryBuilt.id, input: calldata(SELECTOR.transfer, bob, units(5, 12)), gasLimit: '65000', gasUsed: '48000', ...exit(EXIT.returned)})),
        asToken: factoryBuilt,
    }),
    play: all(cardsFit, async ({canvas}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Contract')).toBeVisible()
        const tokenLink = header.getByRole('link', {name: /Token/})
        expect(tokenLink).toHaveAttribute('href', `/token/${factoryBuilt.id}`)
        expect(tokenLink.textContent!.trim()).toBe('Token')
        expect(tokenLink.textContent).not.toContain('(')
    }),
}

const stonesNft = nftCollection(0, 'ERC721')
const unnamed1155 = nftCollection(1, 'ERC1155', {name: null, symbol: null})

// an NFT contract links to its collection page beside its standard badge
export const NftContract: StoryObj = {
    ...addressPage(stonesNft.id, {asNft: stonesNft}),
    play: all(cardsFit, async ({canvas}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByRole('link', {name: /Numen Genesis Stones/})).toHaveAttribute('href', `/nft/${stonesNft.id}`)
        await expect(header.getByText('ERC721')).toBeVisible()
        await expect(header.getByText('Contract')).toBeVisible()
    }),
}

// an unnamed ERC1155 contract falls back to NFT Collection without a symbol suffix
export const NftContractNoMetadata: StoryObj = {
    ...addressPage(unnamed1155.id, {asNft: unnamed1155}),
    play: all(cardsFit, async ({canvas}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        const nftLink = header.getByRole('link', {name: /NFT Collection/})
        expect(nftLink).toHaveAttribute('href', `/nft/${unnamed1155.id}`)
        expect(nftLink.textContent!.trim()).toBe('NFT Collection')
        expect(nftLink.textContent).not.toContain('(')
        await expect(header.getByText('ERC1155')).toBeVisible()
        await expect(header.getByText('Contract')).toBeVisible()
    }),
}

// under revive an H160 mapped to a native Numen account works on Numen only
const SS58_OWNER = account(3)
export const MappedToAnAccountUnderRevive: StoryObj = {
    ...addressPage(alice, {mapped: [{id: SS58_OWNER, balance: '5000000000000000000'}], specVersion: REVIVE_SPEC}),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('heading', {level: 1})).toHaveTextContent('0x address')
        const badge = canvas.getByText('Numen only')
        await expect(badge).toBeVisible()
        expect(badge.dataset.variant).toBe('neg')
        expect(within(canvasElement).getByText('Derived from').parentElement!.textContent).toBe(`Derived from${ss58Encode(SS58_OWNER, chainInfo.ss58)}balances live there`)
    },
}

// an unindexed H160 under Revive pads with 0xEE and reads its balance from the fallback account
export const PaddedUnderRevive: StoryObj = {
    ...addressPage(alice, {
        fallback: {id: evmMappedAccount(alice, true), balance: '42500000000000000000'},
        specVersion: REVIVE_SPEC,
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByRole('heading', {level: 1})).toHaveTextContent('EVM address')
        expect(canvas.queryByText('Numen only')).toBeNull()
        expect(mapping(canvasElement)).toBe(`Mapped substrate account${ss58Encode(alice + 'ee'.repeat(12), chainInfo.ss58)}both ways, balances live there`)
        expect(overviewValue(canvasElement, 'NUMN Balance').textContent).toBe('42.5 NUMN')
    }),
}

// pin head and day rows to a fixed UTC calendar window so stories never drift across UTC midnight
const HEAD_ISO = '2026-10-20T12:00:00.000Z'
const HEAD_MS = Date.parse(HEAD_ISO)
const fixedDay = (back: number) => new Date(HEAD_MS - back * 86_400_000).toISOString().slice(0, 10)
const RAW_OVERVIEW_DAYS = contractDayRows(contract, 30)
const LAST_OVERVIEW_MS = Date.parse(`${RAW_OVERVIEW_DAYS.at(-1)!.day}T00:00:00Z`)
const OVERVIEW_DAYS = RAW_OVERVIEW_DAYS.map(r => {
    const back = Math.round((LAST_OVERVIEW_MS - Date.parse(`${r.day}T00:00:00Z`)) / 86_400_000)
    const day = fixedDay(back)
    return {...r, id: `${day}-${contract}`, day}
})
const customAbi = parseAbi([
    'function claimReward(uint256 epoch)',
    'function claimReward(uint256 epoch, address to)',
])
const claimV1 = toFunctionSelector(customAbi[0]).toLowerCase()
const claimV2 = toFunctionSelector(customAbi[1]).toLowerCase()
const fourByteSel = '0x12345678'
const rawSel = '0xdeadbeef'

// calling overview with >5 methods (including Sourcify overloads, 4byte, builtin, raw selector, Fallback and Others) and top 5 accounts
export const CallingOverviewRich: StoryObj = {
    ...addressPage(
        contract,
        {
            created: [deploy],
            headTimestamp: HEAD_ISO,
            contractInfo: {
                id: contract,
                deployer: alice,
                deployBlock: deploy.block.height,
                deployTimestamp: FIXED_DEPLOY_TS,
                deployTx: {id: deploy.id},
                activeDays: OVERVIEW_DAYS.length,
                lastCallBlock: 999_990,
                lastCallTimestamp: FIXED_LAST_TS,
            },
            contractMethodDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transfer, calls: 420, failedCalls: 5},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: claimV1, calls: 210, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: claimV2, calls: 150, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: fourByteSel, calls: 90, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: null, calls: 60, failedCalls: 2},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.approve, calls: 40, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: rawSel, calls: 30, failedCalls: 0},
            ],
            contractCallerDays: contractCallerDayRows(contract, OVERVIEW_DAYS.slice(-5), 8),
        },
        {},
        [
            sourcify({body: {match: 'exact_match', abi: customAbi}}),
            fourbyte({functions: {[fourByteSel]: [{name: 'batchExecute(bytes[])'}]}}),
        ]
    ),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        expect(card).not.toBeNull()
        expect(within(card).getByText('Calling Overview')).toBeVisible()
        expect(within(card).getByText('Only data within 30 days is counted')).toBeVisible()

        const methodRows = within(within(card).getByRole('list', {name: 'Methods Distribution'})).getAllByRole('listitem')
        expect(methodRows).toHaveLength(6)
        expect(methodRows[0].textContent).toContain('transfer')
        expect(methodRows[1].textContent).toContain(`claimReward (${claimV1})`)
        expect(methodRows[2].textContent).toContain(`claimReward (${claimV2})`)
        expect(methodRows[3].textContent).toContain('batchExecute')
        expect(methodRows[4].textContent).toContain('Fallback')
        expect(methodRows[5].textContent).toContain('Others')

        await userEvent.hover(methodRows[1])
        expect(methodRows[1].dataset.active).toBe('true')
        await userEvent.unhover(methodRows[1])

        const othersLabel = within(methodRows[5]).getByText('Others')
        await userEvent.hover(othersLabel)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('2 other methods')
        await userEvent.unhover(othersLabel)

        const callerRows = within(within(card).getByRole('list', {name: 'TOP 5 Accounts'})).getAllByRole('listitem')
        expect(callerRows).toHaveLength(5)
        expect(within(card).getByText('Calling Accounts').parentElement!.textContent).toContain('8')
    }),
}

// exact RANK_RING_TOP (5) methods omits Others, and a self-caller renders gray self
export const CallingOverviewFewMethods: StoryObj = {
    ...addressPage(
        contract,
        {
            created: [deploy],
            headTimestamp: HEAD_ISO,
            contractMethodDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transfer, calls: 100, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.approve, calls: 80, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transferFrom, calls: 60, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.withdraw, calls: 40, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: rawSel, calls: 20, failedCalls: 0},
            ],
            contractCallerDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, caller: contract, calls: 180},
                {day: OVERVIEW_DAYS.at(-1)!.day, caller: bob, calls: 120},
            ],
        },
        {},
        [sourcifyUnverified, fourbyte()]
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        const methodRows = within(within(card).getByRole('list', {name: 'Methods Distribution'})).getAllByRole('listitem')
        expect(methodRows).toHaveLength(5)
        expect(within(card).queryByText('Others')).toBeNull()
        expect(methodRows[4].textContent).toContain(rawSel)
        const callerRows = within(within(card).getByRole('list', {name: 'TOP 5 Accounts'})).getAllByRole('listitem')
        expect(callerRows).toHaveLength(2)
        expect(within(callerRows[0]).getByText('self')).toHaveClass('text-dim')
        expect(within(callerRows[0]).queryByRole('link')).toBeNull()
        expect(within(callerRows[1]).getByRole('link')).toHaveAttribute('href', `/address/${bob}`)
        expect(within(card).getByText('Calling Accounts').parentElement!.textContent).toContain('2')
    }),
}

// 6 distinct methods crosses RANK_RING_TOP by one, grouping the sixth into singular Others
export const CallingOverviewSixMethods: StoryObj = {
    ...addressPage(
        contract,
        {
            created: [deploy],
            headTimestamp: HEAD_ISO,
            contractMethodDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transfer, calls: 100, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.approve, calls: 80, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transferFrom, calls: 60, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.withdraw, calls: 40, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.swapExactETHForTokens, calls: 20, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: rawSel, calls: 10, failedCalls: 0},
            ],
            contractCallerDays: [{day: OVERVIEW_DAYS.at(-1)!.day, caller: alice, calls: 310}],
        },
        {},
        [sourcifyUnverified, fourbyte()]
    ),
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        const methodRows = within(within(card).getByRole('list', {name: 'Methods Distribution'})).getAllByRole('listitem')
        expect(methodRows).toHaveLength(6)
        const othersLabel = within(methodRows[5]).getByText('Others')
        await expect(othersLabel).toBeVisible()
        await userEvent.hover(othersLabel)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('1 other method')
        await userEvent.unhover(othersLabel)
    }),
}

// calling overview with no calls in the last 30 days shows No Data in both sections
export const CallingOverviewEmpty: StoryObj = {
    ...addressPage(contract, {
        created: [deploy],
        headTimestamp: HEAD_ISO,
        contractMethodDays: [],
        contractCallerDays: [],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        expect(within(card).getAllByText('No Data')).toHaveLength(2)
        expect(within(card).getByText('Calling Accounts').parentElement!.textContent).toContain('0')
    }),
}

// a genesis-only head with null timestamp omits the 30-day calling overview window and shows No Data
export const CallingOverviewGenesisHead: StoryObj = {
    ...addressPage(contract, {
        created: [deploy],
        headTimestamp: null,
        contractMethodDays: [{day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.transfer, calls: 100, failedCalls: 0}],
        contractCallerDays: [{day: OVERVIEW_DAYS.at(-1)!.day, caller: alice, calls: 100}],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        expect(within(card).getAllByText('No Data')).toHaveLength(2)
    }),
}

// long overloaded method names, INT_MAX call counts, and long labeled callers stay inside Calling Overview at 320px
const extremeAbi = parseAbi([
    'function executeCrossChainLiquidityRebalanceAndSettlement(uint256 epoch)',
    'function executeCrossChainLiquidityRebalanceAndSettlement(uint256 epoch, address recipient)',
])
const extremeSel1 = toFunctionSelector(extremeAbi[0]).toLowerCase()
const extremeSel2 = toFunctionSelector(extremeAbi[1]).toLowerCase()

export const CallingOverviewExtremes: StoryObj = {
    ...addressPage(
        contract,
        {
            created: [deploy],
            headTimestamp: HEAD_ISO,
            contractMethodDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: extremeSel1, calls: 2_147_483_647, failedCalls: 123_456},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: extremeSel2, calls: 1_000_000_000, failedCalls: 0},
                {day: OVERVIEW_DAYS.at(-1)!.day, selector: SELECTOR.swapExactETHForTokens, calls: 500_000_000, failedCalls: 0},
            ],
            contractCallerDays: [
                {day: OVERVIEW_DAYS.at(-1)!.day, caller: BRIDGE_EVM, calls: 2_147_483_647},
                {day: OVERVIEW_DAYS.at(-1)!.day, caller: BRIDGE_DEPLOYER, calls: 1_000_000_000},
                {day: OVERVIEW_DAYS.at(-1)!.day, caller: alice, calls: 500_000_000},
            ],
        },
        {},
        [sourcify({body: {match: 'exact_match', abi: extremeAbi}}), fourbyte()]
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = canvasElement.querySelector<HTMLElement>('[data-slot="calling-overview"]')!
        const methodRows = within(within(card).getByRole('list', {name: 'Methods Distribution'})).getAllByRole('listitem')
        expect(methodRows).toHaveLength(3)
        expect(methodRows[0].textContent).toContain(`executeCrossChainLiquidityRebalanceAndSettlement (${extremeSel1})`)
        const callerRows = within(within(card).getByRole('list', {name: 'TOP 5 Accounts'})).getAllByRole('listitem')
        expect(callerRows).toHaveLength(3)
        expect(callerRows[0].textContent).toContain('Hyperlane Bridge')
    }),
}

// a contract with no deployment metadata and no activity blocks hides Deployment Information and dashes First Seen and Latest Activity
export const ContractNoDeploymentMeta: StoryObj = {
    ...addressPage(contract, {
        contractInfo: {
            id: contract,
            deployer: null,
            deployBlock: null,
            deployTimestamp: null,
            deployTx: null,
            lastCallBlock: null,
            lastCallTimestamp: null,
        },
        evmAddress: null,
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const card = overviewCard(canvasElement)
        expect(within(card).queryByText('Deployment Information')).toBeNull()
        expect(overviewValue(canvasElement, 'First Seen').textContent).toBe('—')
        expect(overviewValue(canvasElement, 'Latest Activity').textContent).toBe('—')
    }),
}
