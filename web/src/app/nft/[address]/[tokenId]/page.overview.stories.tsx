import type {StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, waitFor, within} from 'storybook/test'
import wtmr from '@/assets/tokens/wtmr.svg'
import NftItemMediaSection from '@/components/NftItemMediaSection'
import {shortHash} from '@/lib/format'
import type {NftCollectionRow} from '@/lib/gql'
import {
    classifyAnimationUrl,
    decodeDataJsonUri,
    normalizeNftMetadata,
    resolveMediaUrl,
    substituteErc1155Uri,
} from '@/lib/nftMetadata'
import {NFT_LONG_ID} from '../../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectFits, expectTimesFit} from '../../../../../.storybook/fit'
import {withNetworkConfig} from '../../../../../.storybook/networkConfig'
import {mockJsonUrl, nftUriRpc, svgDataUri, utf8Base64JsonUri} from '../../../../../.storybook/nftMetadata'
import {pageMeta} from '../../../../../.storybook/page'
import {encodeRevert} from '../../../../../.storybook/rpc'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Overview', ...pageMeta(NftItemPage)}

const FIXED_DEPLOY_TS = '2026-09-20T08:35:06.000Z'

const card = (root: HTMLElement, title: 'Overview' | 'Basic Info' | 'Off-chain Metadata') =>
    within(root).getByText(title, {selector: 'div, span'}).closest<HTMLElement>('[data-slot=card]')!
const rowValue = (root: HTMLElement, title: 'Overview' | 'Basic Info' | 'Off-chain Metadata', label: string) =>
    within(card(root, title)).getByText(label, {selector: 'div'}).nextElementSibling as HTMLElement

const deployedStones: NftCollectionRow = {...stones, deployTx: {...stones.deployTx!, timestamp: FIXED_DEPLOY_TS}}
const deployedBadges: NftCollectionRow = {...badges, deployTx: {...badges.deployTx!, timestamp: FIXED_DEPLOY_TS}}

const STONE_42_JSON = 'https://ipfs.io/ipfs/QmGenesisStones/42.json'
const STONE_42_IMG = 'https://ipfs.io/ipfs/QmGenesisStones/42.svg'
const STONE_42_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360"><rect width="360" height="360" fill="#eaf6f9"/><polygon points="180,48 278,180 180,276 82,180" fill="#0891b2"/><polygon points="180,48 278,180 180,170" fill="#ffffff" opacity="0.3"/></svg>`
const LONG_DESCRIPTION =
    'A crystalline specimen scanned during the Numen mainnet genesis epoch. Every facet encodes the spectral eigenvalues verified offline by PoScan miners and anchored permanently to the chain. '.repeat(
        3
    )

const stone42Handlers = [
    nftUriRpc('ERC721', {'42': 'ipfs://QmGenesisStones/42.json'}),
    mockJsonUrl(STONE_42_JSON, {
        name: 'Genesis Stone #42',
        description: LONG_DESCRIPTION.trim(),
        image: 'ipfs://QmGenesisStones/42.svg',
        external_url: 'https://numen-network.org/nft/42',
        attributes: [
            {trait_type: 'Material', value: 'Obsidian'},
            {trait_type: 'Harmonic Rank', display_type: 'number', value: 7, max_value: 100},
            {trait_type: 'Yield Boost', display_type: 'boost_percentage', value: 15},
            {trait_type: 'Bonus Score', display_type: 'boost_number', value: 25},
            {trait_type: 'Scanned', display_type: 'date', value: 1726275600},
            {trait_type: 'Genesis', value: true},
        ],
    }),
    http.get(STONE_42_IMG, () => new HttpResponse(STONE_42_SVG, {headers: {'content-type': 'image/svg+xml'}})),
]

export const Erc721Held: StoryObj = {
    ...nftItemPage(deployedStones, stone42, {msw: stone42Handlers}),
    play: all(cardsFit, async ({canvas, canvasElement, userEvent}) => {
        const headingLink = within(canvas.getByRole('heading', {level: 1})).getByRole('link', {name: 'Numen Genesis Stones'})
        expect(headingLink).toHaveAttribute('href', `/nft/${stones.id}`)
        expect(rowValue(canvasElement, 'Overview', 'Token ID').textContent).toContain('42')
        expect(within(rowValue(canvasElement, 'Overview', 'Holder')).getByRole('link', {name: shortHash(stone42.owner!)})).toHaveAttribute(
            'href',
            `/address/${stone42.owner}`
        )
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('1')
        expect(rowValue(canvasElement, 'Overview', 'Transfers').textContent).toBe('2')
        expect(within(card(canvasElement, 'Overview')).queryByText('Total Supply')).toBeNull()

        expect(within(rowValue(canvasElement, 'Basic Info', 'Contract')).getByRole('link', {name: shortHash(stones.id)})).toHaveAttribute(
            'href',
            `/address/${stones.id}`
        )
        expect(rowValue(canvasElement, 'Basic Info', 'Issuing Time').textContent).toContain('2026-09-20 08:35:06 (UTC)')
        expectTimesFit(card(canvasElement, 'Basic Info'))

        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('Genesis Stone #42')).toBeVisible())
        expect(within(metaCard).getByText('Obsidian')).toBeVisible()
        expect(within(metaCard).getByText('7 / 100')).toBeVisible()
        expect(within(metaCard).getByText('+15%')).toBeVisible()
        expect(within(metaCard).getByText('+25')).toBeVisible()
        expect(within(metaCard).getByText('2024-09-14')).toBeVisible()
        expect(within(metaCard).getByText('True')).toBeVisible()

        // toggle description expansion and return to collapsed preview
        await userEvent.click(within(metaCard).getByRole('button', {name: 'More'}))
        await expect(within(metaCard).getByRole('button', {name: 'Less'})).toBeVisible()
        await userEvent.click(within(metaCard).getByRole('button', {name: 'Less'}))

        // toggle raw JSON preview
        await userEvent.click(within(metaCard).getByRole('button', {name: 'Raw Data'}))
        await expect(within(metaCard).getByText(/"trait_type": "Material"/)).toBeVisible()
        await userEvent.click(within(metaCard).getByRole('button', {name: 'Raw Data'}))

        // open zoom dialog via artwork click and close cleanly
        await userEvent.click(canvas.getByRole('button', {name: 'Zoom'}))
        const dialog = await within(document.body).findByRole('dialog')
        await expect(within(dialog).getByRole('heading', {name: 'Genesis Stone #42'})).toBeVisible()
        await userEvent.keyboard('{Escape}')
        await waitFor(() => expect(within(document.body).queryByRole('dialog')).toBeNull())
        expectFits(metaCard)
    }),
}

export const Erc721Burned: StoryObj = {
    ...nftItemPage(deployedStones, {...stone42, owner: null, holderCount: 0}, {
        msw: [nftUriRpc('ERC721', {'42': encodeRevert('ERC721NonexistentToken')})],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Holder').textContent).toBe('—')
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('0')
        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('Failed to load')).toBeVisible())
    }),
}

const ONCHAIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#1a1c22"/><circle cx="120" cy="120" r="72" fill="#0891b2"/><text x="120" y="126" text-anchor="middle" fill="#ffffff" font-size="22">NUMN</text></svg>`

export const Erc721OnChainSvg: StoryObj = {
    ...nftItemPage(deployedStones, stone42, {
        msw: [
            nftUriRpc('ERC721', {
                '42': utf8Base64JsonUri({
                    name: 'On-chain Glyph #42 — 刻石',
                    description: 'Fully embedded JSON and SVG stored on chain.',
                    image: `data:image/svg+xml;utf8,${ONCHAIN_SVG}`,
                    attributes: [{trait_type: 'Storage', value: 'On-chain'}],
                }),
            }),
        ],
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('On-chain Glyph #42 — 刻石')).toBeVisible())
        expect(canvas.getByText('On-chain SVG')).toBeVisible()
        const img = canvas.getByAltText('On-chain Glyph #42 — 刻石')
        expect(img.tagName).toBe('IMG')
        expect(img.getAttribute('src')).toMatch(/^data:image\/svg\+xml/)
        // data: URIs must never emit an Open in New Tab link
        expect(canvas.queryByRole('link', {name: /Open in New Tab/})).toBeNull()
        // SVG must never be injected inline into the page DOM
        expect(canvasElement.querySelector('svg text')).toBeNull()
    }),
}

const BADGE_HEX = BigInt(NFT_LONG_ID).toString(16).padStart(64, '0')
const BADGE_JSON_URL = `https://nft.test/1155/${BADGE_HEX}.json`
const BADGE_VIDEO_URL = 'https://nft.test/1155/demo.mp4'

export const Erc1155WithSupply: StoryObj = {
    ...nftItemPage(deployedBadges, badgeLong, {
        msw: [
            nftUriRpc('ERC1155', () => 'https://nft.test/1155/{id}.json'),
            mockJsonUrl(BADGE_JSON_URL, {
                name: 'Founding Validator Crest',
                description: 'Issued to genesis validators.',
                image: svgDataUri('Validator Crest', '#ef930b', '#fdf3e2'),
                animation_url: BADGE_VIDEO_URL,
                properties: {
                    tier: {name: 'Tier', value: 'Genesis'},
                    epoch: 1,
                },
            }),
        ],
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('ERC1155')).toBeVisible()
        expect(rowValue(canvasElement, 'Overview', 'Token ID').textContent).toContain(NFT_LONG_ID)
        expect(within(card(canvasElement, 'Overview')).queryByText('Holder')).toBeNull()
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('15')
        expect(rowValue(canvasElement, 'Overview', 'Transfers').textContent).toBe('28')
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('1,000')

        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('Founding Validator Crest')).toBeVisible())
        expect(within(metaCard).getByText('Genesis')).toBeVisible()
        expect(within(metaCard).getByText('1')).toBeVisible()
        expect(canvasElement.querySelector('video')).not.toBeNull()
        expect(canvasElement.querySelector('iframe')).toBeNull()
        expectFits(card(canvasElement, 'Overview'), card(canvasElement, 'Basic Info'), metaCard)
    }),
}

export const Erc1155NoSupply: StoryObj = {
    ...nftItemPage(deployedBadges, {...badgeLong, totalSupply: null}, {
        msw: [
            nftUriRpc('ERC1155', () => 'https://nft.test/1155/audio/{id}.json'),
            mockJsonUrl(`https://nft.test/1155/audio/${BADGE_HEX}.json`, {
                name: 'PoScan Acoustic Sample',
                image: svgDataUri('Audio NFT', '#7c3aed', '#f3effe'),
                animation_url: 'https://nft.test/1155/sample.mp3',
            }),
        ],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(within(card(canvasElement, 'Overview')).queryByText('Total Supply')).toBeNull()
        await waitFor(() => expect(canvasElement.querySelector('audio')).not.toBeNull())
    }),
}

let fetchAttempts = 0

export const MetadataFetchFailedAndRefresh: StoryObj = {
    ...nftItemPage(deployedStones, stone42, {
        msw: [
            nftUriRpc('ERC721', {'42': 'ipfs://QmFlakyMetadata/42.json'}),
            http.get('https://ipfs.io/ipfs/QmFlakyMetadata/42.json', () => {
                fetchAttempts += 1
                if (fetchAttempts === 1) return new HttpResponse('bad gateway', {status: 502})
                return HttpResponse.json({
                    name: 'Recovered Stone #42',
                    image: svgDataUri('Recovered #42', '#4caf50', '#e8f6ee'),
                })
            }),
        ],
    }),
    beforeEach: () => {
        fetchAttempts = 0
    },
    play: all(cardsFit, async ({canvasElement, userEvent}) => {
        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('Failed to load')).toBeVisible())
        // Token URI and external link stay accessible even when off-chain fetch fails
        expect(within(metaCard).getByText('ipfs://QmFlakyMetadata/42.json')).toBeVisible()
        expect(within(metaCard).getByRole('link', {name: /Open in New Tab/})).toHaveAttribute(
            'href',
            'https://ipfs.io/ipfs/QmFlakyMetadata/42.json'
        )
        await userEvent.click(within(metaCard).getByRole('button', {name: 'Refresh'}))
        await waitFor(() => expect(within(metaCard).getByText('Recovered Stone #42')).toBeVisible())
    }),
}

export const EmptyTokenUri: StoryObj = {
    ...nftItemPage(deployedStones, stone42, {
        msw: [nftUriRpc('ERC721', {'42': ''})],
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        const metaCard = card(canvasElement, 'Off-chain Metadata')
        await waitFor(() => expect(within(metaCard).getByText('Empty token URI.')).toBeVisible())
    }),
}

export const RpcUnconfigured: StoryObj = {
    ...nftItemPage(deployedStones, stone42),
    render: () => (
        <NftItemMediaSection
            contract={stones.id}
            tokenId="42"
            standard="ERC721"
            collectionName="Numen Genesis Stones"
            rpcUrl={null}
            ipfsGateway="https://ipfs.io/ipfs/"
        >
            <div />
        </NftItemMediaSection>
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByText('RPC endpoint is not configured for off-chain metadata lookup.')).toBeVisible()
        await expect(canvas.getByRole('button', {name: 'Refresh'})).toBeDisabled()

        // security and URI edge-case invariants
        expect(resolveMediaUrl('javascript:alert(1)')).toBeNull()
        expect(resolveMediaUrl('http://insecure.example/a.png')).toBeNull()
        expect(resolveMediaUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
        expect(resolveMediaUrl('ipfs://ipfs/QmCid/pic.png', 'https://gw.example/ipfs')).toEqual({
            url: 'https://gw.example/ipfs/QmCid/pic.png',
            source: 'IPFS',
        })
        expect(classifyAnimationUrl('https://nft.test/interactive.html')).toEqual({
            url: 'https://nft.test/interactive.html',
            kind: 'external',
            source: 'HTTPS',
        })
        expect(substituteErc1155Uri('ipfs://Qm/{id}.json', '255')).toBe(
            'ipfs://Qm/00000000000000000000000000000000000000000000000000000000000000ff.json'
        )
        const utf8Obj = decodeDataJsonUri(utf8Base64JsonUri({name: '星石 🪨'})) as {name: string}
        expect(utf8Obj.name).toBe('星石 🪨')
        expect(normalizeNftMetadata([1, 2, 3])).toBeNull()
    },
}

export const WithCollectionProfile: StoryObj = withNetworkConfig(
    {
        ...nftItemPage(deployedStones, stone42, {msw: stone42Handlers}),
        play: all(cardsFit, async ({canvas, canvasElement}) => {
            const headingLink = within(canvas.getByRole('heading', {level: 1})).getByRole('link', {name: 'Numen Genesis Stones'})
            expect(headingLink.querySelector('img')).not.toBeNull()
            const linksVal = rowValue(canvasElement, 'Basic Info', 'Links')
            expect(within(linksVal).getAllByRole('link').map(a => a.getAttribute('aria-label'))).toEqual(['Official Website', 'X'])
        }),
    },
    {
        tokens: {
            [stones.id]: {
                logo: wtmr.src,
                links: {
                    website: 'https://stones.example',
                    x: 'https://x.com/numen_stones',
                },
            },
        },
    }
)
