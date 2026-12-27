import type {ChainProps, DbHead} from '@/lib/chain'
import {fmtSpan} from '@/lib/format'
import {balanceConstant, blocksConstant, knownRuntime} from '@/lib/runtime'

/** Registration and session rules at the indexed head. */
export function validatorRules(head: DbHead, chain: ChainProps) {
    const spec = head.specVersion
    const value = (name: string) => blocksConstant(spec, `Validator.${name}`)
    const span = (name: string) => fmtSpan(value(name) * chain.blockTime, 'd')
    const maxValidators = value('MaxValidators')
    if (!knownRuntime(spec).hasStorageItem('Validator.ValidatorBonds')) {
        return {bonded: false as const, maxValidators, lockDuration: span('LockDuration'), renewEvery: span('RenewInterval')}
    }
    if (chain.totalBondedEscrow == null) throw new Error('Missing total bonded escrow at block ' + head.height)
    return {
        bonded: true as const,
        maxValidators,
        minimum: balanceConstant(spec, 'Validator.MinBond'),
        total: chain.totalBondedEscrow,
        unbonding: span('UnbondingDuration'),
        offlineThreshold: value('OfflineThreshold'),
    }
}

export type ValidatorRules = ReturnType<typeof validatorRules>
