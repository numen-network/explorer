import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, spyOn, waitFor} from 'storybook/test'
import {minedObject, topology} from '../../../mock/fixtures/blocks.js'
import {expectFits} from '../../.storybook/fit'
import DownloadObj from './DownloadObj'

const PROTOCOL = 'poscan-v1'
const {faces} = topology(PROTOCOL)
const {vertices} = minedObject(9, PROTOCOL)

const meta = {
    title: 'Components/DownloadObj',
    component: DownloadObj,
    args: {vertices, faces, name: 'block-9.obj'},
} satisfies Meta<typeof DownloadObj>

export default meta
type Story = StoryObj<typeof meta>

let blobs: Blob[] = []
let downloads: string[] = []

export const ButtonAndDownload: Story = {
    render: args => (
        <div className="pt-8">
            <DownloadObj {...args} />
        </div>
    ),
    beforeEach: () => {
        blobs = []
        downloads = []
        const createUrl = spyOn(URL, 'createObjectURL').mockImplementation(obj => {
            if (obj instanceof Blob) blobs.push(obj)
            return 'blob:mock-obj'
        })
        const revokeUrl = spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
        const click = spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            downloads.push(this.download)
        })
        return () => {
            createUrl.mockRestore()
            revokeUrl.mockRestore()
            click.mockRestore()
        }
    },
    play: async ({canvas, canvasElement, userEvent}) => {
        const button = canvas.getByRole('button', {name: 'download obj'})
        expect(button).toBeVisible()
        expectFits(canvasElement.firstElementChild!)

        await userEvent.hover(button)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Download OBJ')
        await userEvent.unhover(button)
        await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

        await userEvent.click(button)
        await waitFor(() => expect(downloads).toEqual(['block-9.obj']))
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-obj')
        expect(blobs).toHaveLength(1)
        expect(blobs[0].type).toBe('model/obj')
        const objText = await blobs[0].text()
        expect(objText).toMatch(/^v -?\d/m)
        expect(objText).toMatch(/^f \d+ \d+ \d+$/m)
    },
}
