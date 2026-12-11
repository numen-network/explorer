import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {NftCollectionRow} from '@/lib/gql'
import {TOKEN_LINKS_TIP} from '@/lib/tokenProfile'
import {evmAddress, proxy} from '../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectFits, expectTimesFit} from '../../../../.storybook/fit'
import {MOCK_TOKEN_LOGO, withNetworkConfig} from '../../../../.storybook/networkConfig'
import {pageMeta} from '../../../../.storybook/page'
import NftCollectionPage from './page'
import {badges, bare721, nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Overview', ...pageMeta(NftCollectionPage)}

const FIXED_DEPLOY_TS = '2026-09-20T08:35:06.000Z'
const FIXED_FIRST_TS = '2026-09-29T20:55:45.000Z'

const card = (root: HTMLElement, title: 'Overview' | 'Basic Info') => within(root).getByText(title, {selector: 'div'}).closest<HTMLElement>('[data-slot=card]')!
const rowValue = (root: HTMLElement, title: 'Overview' | 'Basic Info', label: string) =>
    within(card(root, title)).getByText(label, {selector: 'div'}).nextElementSibling as HTMLElement

const deployedStones: NftCollectionRow = {...stones, deployTx: {...stones.deployTx!, timestamp: FIXED_DEPLOY_TS}}
const deployedBadges: NftCollectionRow = {...badges, ...proxy('Eip1967Direct', evmAddress(40)), deployTx: {...badges.deployTx!, timestamp: FIXED_DEPLOY_TS}}

export const Erc721Deployed: StoryObj = {
    ...nftCollectionPage(deployedStones, {yesterdayTransfers: 12, dayBeforeTransfers: 10}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('ERC721')).toBeVisible()
        expect(header.queryByText('Proxy')).toBeNull()

        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('10,000')
        expect(rowValue(canvasElement, 'Overview', 'Token IDs').textContent).toBe('10,000')
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('1,842')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Total)').textContent).toBe('24,619')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('12 (+20.00%)')

        const issuer = rowValue(canvasElement, 'Basic Info', 'Issuer')
        expect(within(issuer).getByRole('link', {name: shortHash(stones.deployTx!.from)})).toHaveAttribute('href', `/address/${stones.deployTx!.from}`)
        const issuingTime = rowValue(canvasElement, 'Basic Info', 'Issuing Time')
        expect(within(issuingTime).getByRole('link', {name: '#512,000'})).toHaveAttribute('href', '/block/512000')
        expect(issuingTime.textContent).toContain('2026-09-20 08:35:06 (UTC)')
        const creationTx = rowValue(canvasElement, 'Basic Info', 'Creation Tx')
        expect(within(creationTx).getByRole('link', {name: shortHash(stones.deployTx!.id)})).toHaveAttribute('href', `/tx/${stones.deployTx!.id}`)
        expectTimesFit(card(canvasElement, 'Basic Info'))

        const supplyTip = canvas.getByLabelText("Returned by the contract's totalSupply method")
        await userEvent.hover(supplyTip)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent("Returned by the contract's totalSupply method")
        await userEvent.unhover(supplyTip)
    }),
}

export const Erc1155WithProxy: StoryObj = {
    ...nftCollectionPage(deployedBadges, {yesterdayTransfers: 8, dayBeforeTransfers: 10}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('ERC1155')).toBeVisible()
        await expect(header.getByText('Proxy')).toBeVisible()

        expect(within(card(canvasElement, 'Overview')).queryByText('Total Supply')).toBeNull()
        expect(rowValue(canvasElement, 'Overview', 'Token IDs').textContent).toBe('25')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('8 (−20.00%)')

        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(within(impl).getByRole('link', {name: shortHash(evmAddress(40))})).toHaveAttribute('href', `/address/${evmAddress(40)}`)
        expect(impl.textContent).toContain('EIP-1967 · upgradeable')
        expectFits(card(canvasElement, 'Overview'), card(canvasElement, 'Basic Info'))
    }),
}

const proxied = (kind: string, ...implementations: string[]) =>
    nftCollectionPage({...deployedStones, ...proxy(kind, ...implementations)}, {yesterdayTransfers: 12, dayBeforeTransfers: 10})

export const ProxyFixed: StoryObj = {
    ...proxied('Eip1167', evmAddress(41)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Proxy')).toBeVisible()
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(within(impl).getByRole('link', {name: shortHash(evmAddress(41))})).toHaveAttribute('href', `/address/${evmAddress(41)}`)
        expect(impl.textContent).toContain('EIP-1167 · fixed')
    }),
}

export const ProxyDiamond: StoryObj = {
    ...proxied('Eip2535Diamond', evmAddress(42), evmAddress(43), evmAddress(44)),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('Proxy')).toBeVisible()
        const impl = rowValue(canvasElement, 'Basic Info', 'Implementation')
        expect(within(impl).queryByRole('link')).toBeNull()
        expect(impl.textContent).toContain('3 facets')
        expect(impl.textContent).toContain('EIP-2535 · upgradeable')
    }),
}

export const ProxyNamedKind: StoryObj = {
    ...proxied('OpenZeppelin', evmAddress(45)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Basic Info', 'Implementation').textContent).toContain('OpenZeppelin · upgradeable')
    }),
}

export const YesterdayNoPrior: StoryObj = {
    ...nftCollectionPage(deployedStones, {yesterdayTransfers: 5, dayBeforeTransfers: 0}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('5')
    }),
}

export const YesterdayFlat: StoryObj = {
    ...nftCollectionPage(deployedStones, {yesterdayTransfers: 10, dayBeforeTransfers: 10}),
    play: all(cardsFit, async ({canvasElement}) => {
        const cell = rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)')
        expect(cell.textContent).toBe('10 (0.00%)')
        expect(within(cell).getByText('(0.00%)')).toHaveClass('text-muted-foreground')
    }),
}

export const NoMetadataAndFirstSeen: StoryObj = {
    ...nftCollectionPage(bare721, {blockTimes: {[bare721.firstBlock]: FIXED_FIRST_TS}, headTimestamp: null}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expect(canvas.getByRole('heading', {level: 1})).toHaveTextContent(/^NFT Collection$/)
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('—')
        expect(rowValue(canvasElement, 'Overview', 'Transfers (Yesterday)').textContent).toBe('—')
        const basic = card(canvasElement, 'Basic Info')
        expect(within(basic).queryByText('Issuer')).toBeNull()
        expect(within(basic).queryByText('Issuing Time')).toBeNull()
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        expect(rowValue(canvasElement, 'Basic Info', 'First Seen').textContent).toContain('2026-09-29 20:55:45 (UTC)')
        expectTimesFit(basic)
    }),
}

export const FactoryDeployed: StoryObj = {
    ...nftCollectionPage(
        {...stones, deployTx: null},
        {contractInfo: {deployer: evmAddress(9), deployBlock: 512_000, deployTimestamp: FIXED_DEPLOY_TS, deployTx: null}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const basic = card(canvasElement, 'Basic Info')
        expect(within(rowValue(canvasElement, 'Basic Info', 'Issuer')).getByRole('link', {name: shortHash(evmAddress(9))})).toHaveAttribute('href', `/address/${evmAddress(9)}`)
        expect(rowValue(canvasElement, 'Basic Info', 'Issuing Time').textContent).toContain('#512,000')
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        expectTimesFit(basic)
    }),
}

export const FactoryDeployedWithoutIssuer: StoryObj = {
    ...nftCollectionPage(
        {...stones, deployTx: null},
        {contractInfo: {deployer: null, deployBlock: 512_000, deployTimestamp: FIXED_DEPLOY_TS, deployTx: null}}
    ),
    play: all(cardsFit, async ({canvasElement}) => {
        const basic = card(canvasElement, 'Basic Info')
        expect(within(basic).queryByText('Issuer')).toBeNull()
        expect(within(basic).queryByText('Creation Tx')).toBeNull()
        expect(within(basic).queryByText('First Seen')).toBeNull()
        const issuingTime = rowValue(canvasElement, 'Basic Info', 'Issuing Time')
        expect(within(issuingTime).getByRole('link', {name: '#512,000'})).toHaveAttribute('href', '/block/512000')
        expect(issuingTime.textContent).toContain('2026-09-20 08:35:06 (UTC)')
        expectTimesFit(basic)
    }),
}

const STONES_DESC = 'On-chain 3D specimens scanned and verified with PoScan.'

export const WithProfile: StoryObj = withNetworkConfig(
    {
        ...nftCollectionPage(deployedStones, {yesterdayTransfers: 12, dayBeforeTransfers: 10}),
        play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
            const logo = canvas.getByRole('heading', {level: 1}).closest('.mt-6')!.querySelector('img')!
            expect(logo.getBoundingClientRect().width).toBe(40)
            await expect(canvas.getByText(STONES_DESC)).toBeVisible()

            const linksVal = rowValue(canvasElement, 'Basic Info', 'Links')
            expect(within(linksVal).getAllByRole('link').map(a => a.getAttribute('aria-label'))).toEqual(['Official Website', 'X', 'Discord'])

            const linksTip = canvas.getByLabelText(TOKEN_LINKS_TIP)
            await userEvent.hover(linksTip)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(TOKEN_LINKS_TIP)
            await userEvent.unhover(linksTip)
        }),
    },
    {
        tokens: {
            [stones.id]: {
                logo: MOCK_TOKEN_LOGO,
                description: STONES_DESC,
                links: {
                    website: 'https://stones.example',
                    x: 'https://x.com/numen_stones',
                    discord: 'https://discord.gg/stones',
                },
            },
        },
    }
)

const unbrokenCollection: NftCollectionRow = {
    ...deployedStones,
    name: 'https://nft.numen-network.org/unbroken-collection-identifier-string',
    symbol: 'VERYLONGUNBROKENNFTSYMBOLVALUE',
}

export const UnbrokenHeading: StoryObj = {
    ...nftCollectionPage(unbrokenCollection, {yesterdayTransfers: 5, dayBeforeTransfers: 4}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectFits(canvas.getByRole('heading', {level: 1}), card(canvasElement, 'Overview'), card(canvasElement, 'Basic Info'))
    }),
}

export const UndatedFirstSeen: StoryObj = {
    ...nftCollectionPage(bare721, {blockTimes: {[bare721.firstBlock]: null}, headTimestamp: null}),
    play: all(cardsFit, async ({canvasElement}) => {
        const firstSeen = rowValue(canvasElement, 'Basic Info', 'First Seen')
        expect(within(firstSeen).getByRole('link', {name: `#${bare721.firstBlock.toLocaleString('en-US')}`})).toHaveAttribute('href', `/block/${bare721.firstBlock}`)
        expect(firstSeen.textContent).not.toContain('(UTC)')
    }),
}
