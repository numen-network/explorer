import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, waitFor} from 'storybook/test'
import {svgDataUri} from '../../.storybook/nftMetadata'
import NftMedia from './NftMedia'

const meta = {title: 'Components/NftMedia'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const ART = svgDataUri('Stone #42', '#0891b2')
const BROKEN = 'https://nft.test/broken-preview.png'

export const States: Story = {
    parameters: {
        msw: [http.get(BROKEN, () => new HttpResponse(null, {status: 404}))],
    },
    render: () => (
        <div className="space-y-6">
            <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Thumb</div>
                <div className="flex flex-wrap items-center gap-3">
                    <NftMedia variant="thumb" src={ART} alt="Loaded thumb" />
                    <NftMedia variant="thumb" src={null} alt="Loading thumb" loading />
                    <NftMedia variant="thumb" src={null} alt="Empty thumb" />
                    <NftMedia variant="thumb" src={null} alt="Failed thumb" failed />
                    <NftMedia variant="thumb" src={BROKEN} alt="Broken thumb" />
                </div>
            </div>
            <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Card</div>
                <div className="grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={ART} alt="Loaded card" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Loading card" loading />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Empty card" />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={null} alt="Failed card" failed />
                    </div>
                    <div className="overflow-hidden rounded-lg border bg-card">
                        <NftMedia variant="card" src={BROKEN} alt="Broken card" />
                    </div>
                </div>
            </div>
        </div>
    ),
    play: async ({canvas}) => {
        await expect(canvas.getByAltText('Loaded card')).toBeVisible()
        await expect(canvas.getByText('Failed to load')).toBeVisible()
        await waitFor(() => expect(canvas.getByText('Failed to load image')).toBeVisible())
    },
}
