import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, screen, waitFor, within} from 'storybook/test'
import {extrinsicPath} from '@/lib/format'
import type {ExtrinsicRow} from '@/lib/gql'
import {HEAD} from '../../../mock/fixtures.js'
import {evmTransact, mined, timestampSet} from '../../../mock/fixtures/blocks.js'
import {evmAddress, token} from '../../../mock/fixtures/evm.js'
import {expectDotsBetweenFacts, expectFits, expectNoHangingDots} from '../../.storybook/fit'
import {allPreviews, BUSY, CALL_ROWS, FAILED_SUBMIT_BLOCK, previewFromBlock, previewHandler, ROWS, table} from './ExtrinsicsTable.stories.helpers'

const meta = {title: 'Pages/Extrinsics/List'} satisfies Meta
export default meta

// every extrinsic shape, then the rows a pallet filter lists for calls under a root
export const EveryShape: StoryObj = {
    ...table('list', [...ROWS, ...CALL_ROWS]),
    play: async ({canvas, userEvent}) => {
        const help = canvas.getByLabelText('Click to see additional extrinsic information')
        await userEvent.hover(help)
        await expect(await screen.findByRole('tooltip')).toHaveTextContent('Click to see additional extrinsic information')
    },
}

export const OneRow = table('list', ROWS.slice(2, 3))

export const ExpandedTransferWithTip: StoryObj = {
    ...(() => {
        const row = BUSY.extrinsics[2] as ExtrinsicRow
        const id = extrinsicPath(row.id)
        let fetches = 0
        const previews = {[id]: previewFromBlock(BUSY, 2)}
        return {
            ...table('list', [row], [previewHandler(previews, () => { fetches++ })]),
            play: async ({canvas, canvasElement, userEvent}) => {
                fetches = 0
                const expand = canvas.getByRole('button', {name: 'expand'})
                await userEvent.click(expand)
                await expect(await canvas.findByText('291,005,000')).toBeVisible()
                await expect(canvas.getByText('Additional Information')).toBeVisible()
                await expect(canvas.getByRole('link', {name: /See more details/})).toHaveAttribute('href', `/extrinsic/${id}`)
                await expect(canvas.getByText('Resources Consumed & Fee')).toBeVisible()
                await expect(canvas.getByText(/^to miner 0\./)).toBeVisible()
                await expect(canvas.getByText(/^to treasury 0\./)).toBeVisible()
                await expect(canvas.getByText(/Tip 0\.002 NUMN/)).toBeVisible()
                await expect(canvas.getByText(/^to miner$/)).toBeVisible()
                await expect(canvas.getByText('Normal')).toBeVisible()
                await expect(canvas.getByText('Transfers')).toBeVisible()
                // a single transfer keeps its Call tree collapsed so dest/value are not repeated
                await expect(canvas.queryByRole('tab', {name: 'JSON'})).toBeNull()
                expect(fetches).toBe(1)

                const card = canvasElement.querySelector('[data-slot=card]')!
                expectFits(card)
                expectNoHangingDots(card)
                expectDotsBetweenFacts(card)

                // collapsing and reopening hits the client cache instead of refetching
                await userEvent.click(expand)
                await waitFor(() => expect(canvas.queryByText('Additional Information')).toBeNull())
                await userEvent.click(expand)
                await expect(await canvas.findByText('Additional Information')).toBeVisible()
                expect(fetches).toBe(1)
            },
        }
    })(),
}

export const ExpandedBatchAndNote: StoryObj = {
    ...(() => {
        // index 3 is batchAll (7 transfers, 8 calls > 5 preview limit), index 5 is proxied (2 transfers + System.remark_with_event)
        const rows = [BUSY.extrinsics[3], BUSY.extrinsics[5]] as ExtrinsicRow[]
        return {
            ...table('list', rows),
            play: async ({canvas, canvasElement, userEvent}) => {
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                await expect(await canvas.findByText(/2 more transfers on the extrinsic page/)).toBeVisible()
                await expect(canvas.getByText(/3 more calls on the extrinsic page/)).toBeVisible()
                await expect(await canvas.findByText(/payroll for september, approved by the board on the 28th/)).toBeVisible()
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}

export const ExpandedFailed: StoryObj = {
    ...(() => {
        const failedRow = BUSY.extrinsics[4] as ExtrinsicRow
        const unappliedRow = CALL_ROWS[1]
        const previews = {
            ...allPreviews([BUSY, FAILED_SUBMIT_BLOCK]),
        }
        return {
            ...table('list', [failedRow, unappliedRow], [previewHandler(previews)]),
            play: async ({canvas, canvasElement, userEvent}) => {
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                await expect(await canvas.findByText('Extrinsic failed · Token.FundsUnavailable')).toBeVisible()
                await expect((await canvas.findAllByRole('tab', {name: 'Table'}))[0]).toBeVisible()
                await expect(canvas.getByText('ConvictionVoting.NotVoter')).toBeVisible()
                await expect(canvas.getByText('The given account did not vote on the poll.')).toBeVisible()
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}

export const ExpandedUnsigned: StoryObj = {
    ...(() => {
        const row = BUSY.extrinsics[0] as ExtrinsicRow
        return {
            ...table('list', [row]),
            play: async ({canvas, userEvent}) => {
                await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
                await expect(await canvas.findByText('Mandatory')).toBeVisible()
                await expect(canvas.getByText('Pays no fee')).toBeVisible()
                await expect(canvas.getByText('now')).toBeVisible()
            },
        }
    })(),
}

export const ExpandedEvm: StoryObj = {
    ...(() => {
        const okRow = BUSY.extrinsics[6] as ExtrinsicRow
        const revertedBlock = mined(HEAD - 125, [timestampSet, evmTransact])
        const revRow = revertedBlock.extrinsics[1] as ExtrinsicRow
        const okPreview = previewFromBlock(BUSY, 6)
        const decoy = {
            ...okPreview.tokenTransfers[0],
            id: `${okPreview.tokenTransfers[0].id}-poison`,
            from: evmAddress(9),
            to: evmAddress(10),
            amount: '0',
            thirdParty: true,
            token: {id: token(2).id, symbol: token(2).symbol, decimals: token(2).decimals},
        }
        const previews = {
            [extrinsicPath(okRow.id)]: {...okPreview, tokenTransfers: [...okPreview.tokenTransfers, decoy], tokenTransferCount: 2},
            [extrinsicPath(revRow.id)]: previewFromBlock(revertedBlock, 1, {
                evm: {
                    ...previewFromBlock(revertedBlock, 1).evm!,
                    to: null,
                    contractAddress: null,
                    value: '1000000000000000000',
                    success: false,
                    error: 'Insufficient balance',
                },
                tokenTransfers: [],
                tokenTransferCount: 0,
            }),
        }
        return {
            ...table('list', [okRow, revRow], [previewHandler(previews)]),
            play: async ({canvas, canvasElement, userEvent}) => {
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                await expect(await canvas.findByText('Token transfers')).toBeVisible()
                await expect(await canvas.findByText('EVM failed')).toBeVisible()
                await expect(canvas.getByRole('img', {name: 'Suspected address poisoning'})).toBeVisible()
                await expect(canvas.getByText('Insufficient balance')).toBeVisible()
                await expect(canvas.getByText('Contract creation')).toBeVisible()
                await expect(canvas.getByText(/1 NUMN/)).toBeVisible()
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}

export const ExpandedLoading: StoryObj = {
    ...table('list', [BUSY.extrinsics[2] as ExtrinsicRow], [http.get('*/api/extrinsic/:id', () => new Promise(() => {}))]),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        await expect(await canvas.findByText('Loading extrinsic…')).toBeVisible()
        // row-level fee split renders immediately without waiting for the network
        await expect(canvas.getByText(/^to miner 0\./)).toBeVisible()
        await expect(canvas.getByText(/^to treasury 0\./)).toBeVisible()
    },
}

export const ExpandedNotFound: StoryObj = {
    ...table('list', [BUSY.extrinsics[2] as ExtrinsicRow], [http.get('*/api/extrinsic/:id', () => HttpResponse.json({error: 'not_found'}, {status: 404}))]),
    play: async ({canvas, userEvent}) => {
        await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
        await expect(await canvas.findByText('Extrinsic not found')).toBeVisible()
    },
}

export const ExpandedErrorRetry: StoryObj = {
    ...(() => {
        const row = BUSY.extrinsics[2] as ExtrinsicRow
        const preview = previewFromBlock(BUSY, 2)
        let calls = 0
        return {
            ...table('list', [row], [
                http.get('*/api/extrinsic/:id', () => {
                    calls++
                    if (calls === 1) return HttpResponse.json({error: 'boom'}, {status: 500})
                    return HttpResponse.json(preview)
                }),
            ]),
            play: async ({canvas, userEvent}) => {
                calls = 0
                await userEvent.click(canvas.getByRole('button', {name: 'expand'}))
                await expect(await canvas.findByText('Could not load extrinsic details.')).toBeVisible()
                await userEvent.click(canvas.getByRole('button', {name: 'Retry'}))
                await expect(await canvas.findByText('291,005,000')).toBeVisible()
                const panel = canvas.getByText('Additional Information').closest('td')!
                await expect(within(panel).getByText('Transfers')).toBeVisible()
            },
        }
    })(),
}
