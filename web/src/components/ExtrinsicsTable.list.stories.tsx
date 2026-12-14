import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {http, HttpResponse} from 'msw'
import {expect, screen, waitFor, within} from 'storybook/test'
import {extrinsicPath, fmtBalance, shortHash} from '@/lib/format'
import type {ExtrinsicRow} from '@/lib/gql'
import {HEAD} from '../../../mock/fixtures.js'
import {CHAIN_PROPS, evmTransact, mined, timestampSet} from '../../../mock/fixtures/blocks.js'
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
                const total = within(canvas.getByText('Total').closest('span')!).getByText(fmtBalance(previews[id].transferVolume, CHAIN_PROPS.decimals, CHAIN_PROPS.symbol))
                await expect(total).toBeVisible()
                await userEvent.hover(canvas.getByLabelText('Sum of native transfers in this extrinsic'))
                await expect(await screen.findByRole('tooltip')).toHaveTextContent('Sum of native transfers in this extrinsic')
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
                const batchTotal = fmtBalance(previewFromBlock(BUSY, 3).transferVolume, CHAIN_PROPS.decimals, CHAIN_PROPS.symbol)
                const proxyTotal = fmtBalance(previewFromBlock(BUSY, 5).transferVolume, CHAIN_PROPS.decimals, CHAIN_PROPS.symbol)
                const [firstTotal, secondTotal] = canvas.getAllByText('Total').map(el => el.closest('span')!)
                await expect(within(firstTotal).getByText(batchTotal)).toBeVisible()
                await expect(within(secondTotal).getByText(proxyTotal)).toBeVisible()
                const batchTable = firstTotal.parentElement!.nextElementSibling!.querySelector('table')!
                if (window.matchMedia('(min-width: 768px)').matches && batchTable.scrollWidth <= batchTable.parentElement!.clientWidth) {
                    const amountTh = within(batchTable).getByRole('columnheader', {name: 'Amount'})
                    const pr = parseFloat(getComputedStyle(amountTh).paddingRight) || 0
                    const amountRight = amountTh.getBoundingClientRect().right - pr
                    expect(Math.abs(within(firstTotal).getByText(batchTotal).getBoundingClientRect().right - amountRight)).toBeLessThanOrEqual(1)
                }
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
        const mandatoryRow = BUSY.extrinsics[0] as ExtrinsicRow
        const operationalRow = BUSY.extrinsics[1] as ExtrinsicRow
        const previews = {
            [extrinsicPath(mandatoryRow.id)]: previewFromBlock(BUSY, 0),
            [extrinsicPath(operationalRow.id)]: previewFromBlock(BUSY, 1, {dispatchClass: 'Operational'}),
        }
        return {
            ...table('list', [mandatoryRow, operationalRow], [previewHandler(previews)]),
            play: async ({canvas, canvasElement, userEvent}) => {
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                const mandatory = await canvas.findByText('Mandatory')
                const operational = await canvas.findByText('Operational')
                await expect(mandatory).toBeVisible()
                await expect(mandatory).toHaveAttribute('data-variant', 'muted')
                await expect(operational).toBeVisible()
                await expect(operational).toHaveAttribute('data-variant', 'primary')
                await expect(canvas.getAllByText('Pays no fee')).toHaveLength(2)
                await expect(canvas.getByText('now')).toBeVisible()
                await userEvent.hover(operational)
                await expect(await screen.findByRole('tooltip')).toHaveTextContent('System operation allowed to use the full block limits including reserved capacity')
                await userEvent.unhover(operational)
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}

export const ExpandedEvm: StoryObj = {
    ...(() => {
        const okRow = BUSY.extrinsics[6] as ExtrinsicRow
        const deployBlock = mined(HEAD - 124, [timestampSet, evmTransact])
        const deployRow = deployBlock.extrinsics[1] as ExtrinsicRow
        const deployedAddr = evmAddress(42)
        const revertedBlock = mined(HEAD - 125, [timestampSet, evmTransact])
        const revRow = revertedBlock.extrinsics[1] as ExtrinsicRow
        const okPreview = previewFromBlock(BUSY, 6)
        const baseTransfer = okPreview.tokenTransfers[0]
        const decoy = {
            ...baseTransfer,
            id: `${baseTransfer.id}-poison`,
            from: evmAddress(9),
            to: evmAddress(10),
            amount: '0',
            thirdParty: true,
            token: {id: token(2).id, symbol: token(2).symbol, decimals: token(2).decimals},
        }
        const bare = {
            ...baseTransfer,
            id: `${baseTransfer.id}-bare`,
            from: evmAddress(3),
            to: evmAddress(4),
            amount: '12345',
            thirdParty: false,
            token: {id: token(9).id, symbol: null, decimals: null},
        }
        const extra1 = {
            ...baseTransfer,
            id: `${baseTransfer.id}-extra-1`,
            from: evmAddress(5),
            to: evmAddress(6),
            amount: '25000000',
            thirdParty: false,
            token: {id: token(0).id, symbol: token(0).symbol, decimals: token(0).decimals},
        }
        const extra2 = {
            ...baseTransfer,
            id: `${baseTransfer.id}-extra-2`,
            from: evmAddress(7),
            to: evmAddress(8),
            amount: '50000000',
            thirdParty: false,
            token: {id: token(0).id, symbol: token(0).symbol, decimals: token(0).decimals},
        }
        const previews = {
            [extrinsicPath(okRow.id)]: {
                ...okPreview,
                tokenTransfers: [baseTransfer, decoy, bare, extra1, extra2],
                tokenTransferCount: 6,
            },
            [extrinsicPath(deployRow.id)]: previewFromBlock(deployBlock, 1, {
                evm: {
                    ...previewFromBlock(deployBlock, 1).evm!,
                    to: null,
                    contractAddress: deployedAddr,
                    value: '0',
                    success: true,
                    error: null,
                },
                tokenTransfers: [],
                tokenTransferCount: 0,
            }),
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
            ...table('list', [okRow, deployRow, revRow], [previewHandler(previews)]),
            play: async ({canvas, canvasElement, userEvent}) => {
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                await userEvent.click(buttons[2])
                await expect(await canvas.findByText('Token transfers')).toBeVisible()
                await expect(canvas.getByRole('img', {name: 'Suspected address poisoning'})).toBeVisible()
                await expect(canvas.getByText('12,345')).toBeVisible()
                await expect(canvas.getByRole('link', {name: /1 more transfer on the tx page/})).toHaveAttribute('href', `/tx/${okPreview.evm!.id}?tab=transfers`)
                const deployPanel = (await canvas.findByText('Created')).closest('td')!
                await expect(within(deployPanel).getByRole('link', {name: shortHash(deployedAddr)})).toHaveAttribute('href', `/address/${deployedAddr}`)
                await expect(await canvas.findByText('EVM failed')).toBeVisible()
                await expect(canvas.getByText('Insufficient balance')).toBeVisible()
                await expect(canvas.getByText('Contract creation')).toBeVisible()
                await expect(canvas.getByText(/1 NUMN/)).toBeVisible()
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}

// loading, not found, and error-to-retry transitions on one table
export const ExpandedLoadStates: StoryObj = {
    ...(() => {
        const loadingRow = BUSY.extrinsics[2] as ExtrinsicRow
        const notFoundRow = BUSY.extrinsics[3] as ExtrinsicRow
        const retryRow = BUSY.extrinsics[5] as ExtrinsicRow
        const loadingId = extrinsicPath(loadingRow.id)
        const notFoundId = extrinsicPath(notFoundRow.id)
        const retryId = extrinsicPath(retryRow.id)
        const retryPreview = previewFromBlock(BUSY, 5)
        let retryCalls = 0
        return {
            ...table('list', [loadingRow, notFoundRow, retryRow], [
                http.get('*/api/extrinsic/:id', ({params}) => {
                    const id = String(params.id)
                    if (id === loadingId) return new Promise(() => {})
                    if (id === notFoundId) return HttpResponse.json({error: 'not_found'}, {status: 404})
                    if (id === retryId) {
                        retryCalls++
                        if (retryCalls === 1) return HttpResponse.json({error: 'boom'}, {status: 500})
                        return HttpResponse.json(retryPreview)
                    }
                    return HttpResponse.json({error: 'not_found'}, {status: 404})
                }),
            ]),
            play: async ({canvas, canvasElement, userEvent}) => {
                retryCalls = 0
                const buttons = canvas.getAllByRole('button', {name: 'expand'})
                await userEvent.click(buttons[0])
                await userEvent.click(buttons[1])
                await userEvent.click(buttons[2])

                const loadingPanel = (await canvas.findByText('Loading extrinsic…')).closest('td')!
                await expect(within(loadingPanel).getByText(/^to miner 0\./)).toBeVisible()
                await expect(within(loadingPanel).getByText(/^to treasury 0\./)).toBeVisible()

                await expect(await canvas.findByText('Extrinsic not found')).toBeVisible()

                const errorPanel = (await canvas.findByText('Could not load extrinsic details.')).closest('td')!
                await userEvent.click(within(errorPanel).getByRole('button', {name: 'Retry'}))
                await expect(await within(errorPanel).findByText(/payroll for september, approved by the board on the 28th/)).toBeVisible()
                await expect(within(errorPanel).getByText('Transfers')).toBeVisible()
                expectFits(canvasElement.querySelector('[data-slot=card]')!)
            },
        }
    })(),
}
