import {expect, within} from 'storybook/test'
import {at, block, HEAD} from '../../../../../mock/fixtures.js'
import {all, cardsFit} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {specVersions} from '../../../../.storybook/specVersions'
import ReferendumPage from './page'
import {curated, story, withPlay, type Referendum} from './page.stories.helpers'

export default {title: 'Pages/Referendum/Upgrade', ...pageMeta(ReferendumPage)}

const CODE_HASH = '0x4b2de8bf7b0bcaf5f7602da227f713c225a173a6e8ea67dab35ece191a7dacb0'
const INSTALLED_HASH = '0x9a1c6be0d74f3e2215ac08b7f6d1e3a94c2b7d605e18fa3c7b90d2164e8a5f31'

const runtimeCode = (specVersion: number) => {
    const {specName, metadata} = specVersions().find(v => v.specVersion === specVersion)!
    return {id: CODE_HASH, specName, specVersion, implVersion: 1, transactionVersion: 1, metadata}
}

const upgrade = (proposalRuntime: object, title: string, base: Referendum = curated(2), index = 20): Referendum => ({
    ...base,
    id: String(index),
    index,
    title,
    proposalPallet: 'Prime',
    proposalMethod: 'upgrade',
    proposalRuntime,
})

const against = (r: Referendum, replaced: number, installer?: number, head = replaced) =>
    story(r, 'upgrade', {
        blocks: (args: {where?: {height_eq?: number}}) => (args.where?.height_eq != null ? [{...block(args.where.height_eq), specVersion: replaced}] : [{height: HEAD, timestamp: at(HEAD), specVersion: head}]),
        referendums: (args: {where?: {index_eq?: number}}) => (args.where?.index_eq != null ? [r] : installer != null ? [{index: installer, proposalRuntime: {id: INSTALLED_HASH}}] : []),
    })

const section = (root: HTMLElement, title: string) => within(within(root).getByRole('heading', {name: title}).closest('section')!)
const row = (root: HTMLElement, name: string) => within(within(root).getByText(name).closest('tr')!)
const sectionRow = (root: HTMLElement, title: string, name: string) => within(section(root, title).getByText(name).closest('tr')!)

export const NewPalletEndedBeforeLaterUpgrade = withPlay(against(upgrade(runtimeCode(10100), 'Runtime v10100'), 10000, undefined, 10100), all(cardsFit, async ({canvasElement}) => {
    const specRow = row(canvasElement, 'Spec version')
    await expect(specRow.getByText('10000')).toBeVisible()
    await expect(specRow.getByText('10100')).toBeVisible()
    const genesis = sectionRow(canvasElement, 'Pallets', 'GenesisRegistrars')
    await expect(genesis.getByText('Added')).toBeVisible()
    await expect(genesis.getByText('0')).toBeVisible()
    await expect(within(canvasElement).getAllByText('No changes')).toHaveLength(2)
    await expect(within(canvasElement).getByText('Interface changes only')).toBeVisible()
}))

export const ConstantsAndCalls = withPlay(against(upgrade(runtimeCode(10000), 'Runtime v10000'), 100), all(cardsFit, async ({canvasElement}) => {
    const deposit = row(canvasElement, 'Balances.ExistentialDeposit')
    await expect(deposit.getByText('0.000001 NUMN')).toBeVisible()
    await expect(deposit.getByText('0 NUMN')).toBeVisible()
    await expect(deposit.getByText('The minimum amount required to keep an account open.')).toBeVisible()
    await expect(row(canvasElement, 'Identity.remove_registrar').getByText('Added')).toBeVisible()
    await expect(row(canvasElement, 'Prime.remove_registrar').getByText('Removed')).toBeVisible()
    await expect(within(canvasElement).queryByText('System.Version')).toBeNull()
}))

export const InstalledByReferendum = withPlay(against(upgrade(runtimeCode(10100), 'Runtime v10100'), 10000, 7), all(cardsFit, async ({canvasElement}) => {
    await expect(row(canvasElement, 'Spec version').getByRole('link', {name: /#7/})).toHaveAttribute('href', '/referendum/7')
    await expect(row(canvasElement, 'Code hash').getAllByRole('button')).toHaveLength(2)
}))

const enactedUpgrade = upgrade(runtimeCode(10100), 'Enacted runtime v10100', curated(0), 21)
export const EnactedAgainstPreviousBlock = withPlay(
    story(enactedUpgrade, 'upgrade', {
        blocks: (args: {where?: {height_eq?: number}}) => {
            const h = args.where?.height_eq
            if (h != null) return [{...block(h), specVersion: h === 597_279 || h === 520_000 ? 10000 : 10100}]
            return [{height: HEAD, timestamp: at(HEAD), specVersion: 10100}]
        },
        referendums: (args: {where?: {index_eq?: number}}) => (args.where?.index_eq != null ? [enactedUpgrade] : []),
    }),
    all(cardsFit, async ({canvasElement}) => {
        const specRow = row(canvasElement, 'Spec version')
        await expect(specRow.getByText('10000')).toBeVisible()
        await expect(specRow.getByText('10100')).toBeVisible()
        await expect(sectionRow(canvasElement, 'Pallets', 'GenesisRegistrars').getByText('Added')).toBeVisible()
    })
)

const ongoingUpgrade = upgrade(runtimeCode(10200), 'Ongoing runtime v10200', curated(5), 22)
export const OngoingAgainstHead = withPlay(against(ongoingUpgrade, 10000, undefined, 10100), all(cardsFit, async ({canvasElement}) => {
    const specRow = row(canvasElement, 'Spec version')
    await expect(specRow.getByText('10100')).toBeVisible()
    await expect(specRow.getByText('10200')).toBeVisible()
    await expect(sectionRow(canvasElement, 'Pallets', 'Revive').getByText('Added')).toBeVisible()
}))

export const ImplAndTxVersionChanged = withPlay(
    against(upgrade({...runtimeCode(10100), implVersion: 2, transactionVersion: 3}, 'Runtime v10100 with impl and tx bumps'), 10000),
    all(cardsFit, async ({canvasElement}) => {
        const implRow = row(canvasElement, 'Impl version')
        await expect(implRow.getByText('1')).toBeVisible()
        await expect(implRow.getByText('2')).toBeVisible()
        const txRow = row(canvasElement, 'Transaction version')
        await expect(txRow.getByText('1')).toBeVisible()
        await expect(txRow.getByText('3')).toBeVisible()
    })
)

export const LogicOnlyUpgrade = withPlay(
    against(upgrade({...runtimeCode(10100), specVersion: 10101}, 'Logic-only runtime v10101'), 10100),
    all(cardsFit, async ({canvasElement}) => {
        const specRow = row(canvasElement, 'Spec version')
        await expect(specRow.getByText('10100')).toBeVisible()
        await expect(specRow.getByText('10101')).toBeVisible()
        await expect(within(canvasElement).queryByText('Impl version')).toBeNull()
        await expect(within(canvasElement).queryByText('Transaction version')).toBeNull()
        await expect(within(canvasElement).getAllByText('No changes')).toHaveLength(3)
    })
)

export const NotARuntime = withPlay(against(upgrade({id: CODE_HASH, specName: null, specVersion: null, implVersion: null, transactionVersion: null, metadata: null}, 'Upgrade with bytes that do not run'), 10000), all(cardsFit, async ({canvasElement}) => {
    await expect(row(canvasElement, 'Spec version').getByText('Null')).toBeVisible()
    await expect(within(canvasElement).queryByText('Constants')).toBeNull()
}))

export const ReviveRatios = withPlay(against(upgrade(runtimeCode(10200), 'Runtime v10200'), 10100), all(cardsFit, async ({canvasElement}) => {
    await expect(row(canvasElement, 'Revive.MaxEthExtrinsicWeight').getByText('90%')).toBeVisible()
    await expect(row(canvasElement, 'Revive.CodeHashLockupDepositPercent').getByText('30%')).toBeVisible()
    await expect(row(canvasElement, 'Balances.ExistentialDeposit').getByText('0.000000000000000001 NUMN')).toBeVisible()
    await expect(sectionRow(canvasElement, 'Pallets', 'Revive').getByText('Added')).toBeVisible()
    await expect(sectionRow(canvasElement, 'Pallets', 'Ethereum').getByText('Removed')).toBeVisible()
    await expect(sectionRow(canvasElement, 'Pallets', 'EVM').getByText('Removed')).toBeVisible()
    await expect(sectionRow(canvasElement, 'Pallets', 'BaseFee').getByText('Removed')).toBeVisible()
}))
