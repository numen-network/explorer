export interface Deposit {
    who: string
    amount: bigint
}

export interface FeeRecipients {
    author: string | undefined
    treasury: string
    validatorPot: string | null
}

function split(miner: bigint, rest: bigint, recipients: FeeRecipients) {
    return recipients.validatorPot == null ? {miner, treasury: rest, validatorPot: 0n} : {miner, treasury: 0n, validatorPot: rest}
}

/**
 * A paying extrinsic ends with the miner's share, the other recipient's
 * share and the miner's tip. Any refund precedes those three deposits.
 */
export function feeShares(extrinsicId: string, tip: bigint, deposits: Deposit[], recipients: FeeRecipients) {
    const [miner, pot, tipped] = deposits.slice(-3)
    const {author, treasury, validatorPot} = recipients
    if (deposits.length < 3 || miner.who !== author || pot.who !== (validatorPot ?? treasury) || tipped.who !== author || tipped.amount !== tip) {
        throw new Error(`extrinsic ${extrinsicId} does not close with the expected fee shares and tip of ${tip}`)
    }
    return split(miner.amount, pot.amount, recipients)
}

/**
 * Revive charges the sender for rounding gas up to whole units. The two
 * deposits for that charge precede the optional refund and fee settlement.
 */
export function gasRoundUp(deposits: Deposit[], payer: string, recipients: FeeRecipients) {
    const before = deposits.slice(0, -3)
    if (before[before.length - 1]?.who === payer) before.pop()
    const [miner, pot] = before.slice(-2)
    if (before.length < 2 || miner.who !== recipients.author || pot.who !== (recipients.validatorPot ?? recipients.treasury)) return split(0n, 0n, recipients)
    return split(miner.amount, pot.amount, recipients)
}
