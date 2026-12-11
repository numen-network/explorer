import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import * as echarts from 'echarts'
import {expect, screen, spyOn, waitFor, within} from 'storybook/test'
import {Card, CardAction, CardContent, CardHeader, CardTitle} from '@/components/ui/card'
import {Empty, EmptyDescription} from '@/components/ui/empty'
import {expectFits, expectLegibleAxes} from '../../.storybook/fit'
import {ChartFrame, ChartMenu, ChartStage} from './ChartFrame'
import {SeriesChart} from './charts'

const meta = {
    title: 'Components/ChartFrame',
    component: ChartFrame,
    args: {
        title: 'Blocks Produced',
        filename: 'blocks',
        enabled: true,
        children: null,
    },
} satisfies Meta<typeof ChartFrame>
export default meta
type Story = StoryObj<typeof meta>

const LABELS = ['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17']
const VALUES = [8640, 8420, 8710, 8590]

function DemoCard({enabled = true}: {enabled?: boolean}) {
    return (
        <ChartFrame title="Blocks Produced" filename="blocks" enabled={enabled}>
            <Card className="min-w-0 gap-3 py-4 [--card-spacing:--spacing(5)]">
                <CardHeader className="items-center">
                    <CardTitle className="text-[15px] font-semibold">Blocks Produced</CardTitle>
                    <CardAction className="self-center">
                        <ChartMenu />
                    </CardAction>
                </CardHeader>
                <CardContent>
                    {enabled ? (
                        <ChartStage>
                            <SeriesChart
                                labels={LABELS}
                                values={VALUES}
                                tips={VALUES.map(v => v.toLocaleString())}
                                name="Blocks"
                                kind="bar"
                                integer
                            />
                        </ChartStage>
                    ) : (
                        <Empty className="h-[240px] p-0 text-wrap">
                            <EmptyDescription className="text-sm text-dim">No data in this range.</EmptyDescription>
                        </Empty>
                    )}
                </CardContent>
            </Card>
        </ChartFrame>
    )
}

export const DownloadPng: Story = {
    render: () => <DemoCard />,
    play: async ({canvas, canvasElement, userEvent}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        const host = canvasElement.querySelector<HTMLElement>('[_echarts_instance_]')!
        const chart = echarts.getInstanceByDom(host)!
        const graphic = chart.getOption().graphic as {
            elements: {type: string; silent: boolean; left: number; top: number; style: {image: string; width: number; height: number; opacity: number}}[]
        }[]
        const mark = graphic[0].elements[0]
        expect(mark.type).toBe('image')
        expect(mark.silent).toBe(true)
        expect(mark.style.image).toBeTruthy()
        expect(mark.style.opacity).toBeCloseTo(0.06)
        expect(mark.style.width).toBe(mark.style.height)
        expect(mark.style.width).toBeGreaterThan(Math.min(chart.getWidth(), chart.getHeight()) * 0.6)
        expect(chart.containPixel({gridIndex: 0}, [mark.left + mark.style.width / 2, mark.top + mark.style.height / 2])).toBe(true)

        let capturedBlob: Blob | null = null
        let capturedName = ''
        const createUrl = URL.createObjectURL.bind(URL)
        const urlSpy = spyOn(URL, 'createObjectURL').mockImplementation((obj: Blob | MediaSource) => {
            if (obj instanceof Blob) capturedBlob = obj
            return createUrl(obj)
        })
        const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            capturedName = this.download
        })
        try {
            await userEvent.click(canvas.getByRole('button', {name: 'Chart menu'}))
            const menu = await screen.findByRole('menu')
            const box = menu.getBoundingClientRect()
            expect(box.left).toBeGreaterThanOrEqual(0)
            expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth)

            await userEvent.click(within(menu).getByRole('menuitem', {name: 'Download PNG File'}))
            await waitFor(() => expect(capturedBlob).not.toBeNull())
            expect(capturedName).toBe('blocks.png')
            expect(capturedBlob!.type).toBe('image/png')

            const bitmap = await createImageBitmap(capturedBlob!)
            try {
                expect(bitmap.width).toBeGreaterThan(chart.getWidth() * 2)
                expect(bitmap.height).toBeGreaterThan(chart.getHeight() * 2)
                const probe = document.createElement('canvas')
                probe.width = bitmap.width
                probe.height = bitmap.height
                const ctx = probe.getContext('2d')!
                ctx.drawImage(bitmap, 0, 0)
                // top-left margin is solid white
                expect([...ctx.getImageData(2, 2, 1, 1).data]).toEqual([255, 255, 255, 255])
                // title row holds dark ink pixels
                const titlePixels = ctx.getImageData(40, 36, 260, 44).data
                let dark = 0
                for (let i = 0; i < titlePixels.length; i += 4) {
                    if (titlePixels[i] < 180) dark++
                }
                expect(dark).toBeGreaterThan(50)
            } finally {
                bitmap.close()
            }
        } finally {
            clickSpy.mockRestore()
            urlSpy.mockRestore()
        }
    },
}

export const ToggleFullScreen: Story = {
    render: () => <DemoCard />,
    play: async ({canvas, canvasElement, userEvent}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        const hostBefore = canvasElement.querySelector<HTMLElement>('[_echarts_instance_]')!
        const instanceBefore = echarts.getInstanceByDom(hostBefore)!
        let fsEl: Element | null = null
        const origDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'fullscreenElement')
        Object.defineProperty(document, 'fullscreenElement', {configurable: true, get: () => fsEl})
        const reqSpy = spyOn(Element.prototype, 'requestFullscreen').mockImplementation(async function (this: Element) {
            fsEl = this
            document.dispatchEvent(new Event('fullscreenchange'))
        })
        const exitSpy = spyOn(document, 'exitFullscreen').mockImplementation(async () => {
            fsEl = null
            document.dispatchEvent(new Event('fullscreenchange'))
        })
        try {
            await userEvent.click(canvas.getByRole('button', {name: 'Chart menu'}))
            const menu = await screen.findByRole('menu')
            await userEvent.click(within(menu).getByRole('menuitem', {name: 'Full Screen'}))

            await waitFor(() => expect(reqSpy).toHaveBeenCalledTimes(1))
            const stage = document.fullscreenElement as HTMLElement
            expect(stage).not.toBeNull()
            await waitFor(() => expect(stage.dataset.fullscreen).toBe('true'))
            expect(within(stage).getByRole('heading', {name: 'Blocks Produced'})).toBeVisible()
            expect(within(stage).getByRole('button', {name: 'Download PNG File'})).toBeVisible()
            expect(within(stage).getByRole('button', {name: 'Exit Full Screen'})).toBeVisible()
            expectFits(stage)
            // chart stays mounted with the same echarts instance across fullscreen transitions
            expect(echarts.getInstanceByDom(stage.querySelector<HTMLElement>('[_echarts_instance_]')!)).toBe(instanceBefore)

            await userEvent.click(within(stage).getByRole('button', {name: 'Exit Full Screen'}))
            await waitFor(() => expect(exitSpy).toHaveBeenCalledTimes(1))
            await waitFor(() => expect(stage.dataset.fullscreen).toBeUndefined())
            expect(within(stage).queryByRole('button', {name: 'Exit Full Screen'})).toBeNull()
        } finally {
            reqSpy.mockRestore()
            exitSpy.mockRestore()
            if (origDesc) Object.defineProperty(document, 'fullscreenElement', origDesc)
            else delete (document as {fullscreenElement?: Element | null}).fullscreenElement
        }
    },
}

export const MenuWithoutFullscreen: Story = {
    beforeEach: () => {
        const ownDesc = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled')
        Object.defineProperty(document, 'fullscreenEnabled', {configurable: true, get: () => false})
        return () => {
            if (ownDesc) Object.defineProperty(document, 'fullscreenEnabled', ownDesc)
            else delete (document as {fullscreenEnabled?: boolean}).fullscreenEnabled
        }
    },
    render: () => <DemoCard />,
    play: async ({canvas, canvasElement, userEvent}) => {
        await waitFor(() => expectLegibleAxes(canvasElement))
        await userEvent.click(canvas.getByRole('button', {name: 'Chart menu'}))
        const menu = await screen.findByRole('menu')
        expect(within(menu).queryByRole('menuitem', {name: 'Full Screen'})).toBeNull()
        await waitFor(() => expect(within(menu).getByRole('menuitem', {name: 'Download PNG File'})).toBeVisible())
    },
}

export const DisabledWhenEmpty: Story = {
    render: () => <DemoCard enabled={false} />,
    play: async ({canvas}) => {
        expect(canvas.getByText('No data in this range.')).toBeVisible()
        expect(canvas.queryByRole('button', {name: 'Chart menu'})).toBeNull()
    },
}
