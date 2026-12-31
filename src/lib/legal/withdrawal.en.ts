import type { PlainLegalDocument } from "@/lib/legal/types";

// The English rendering of withdrawal.de.ts; the German text is the binding one.
export const WITHDRAWAL_EN: PlainLegalDocument = {
  title: "Withdrawal information",
  sections: [
    {
      id: "right",
      heading: "Right of withdrawal",
      blocks: [
        "You have the right to withdraw from this contract within fourteen days without giving any reason. The withdrawal period is fourteen days from the day the contract is made.",
        "To exercise the right of withdrawal, you must inform us ({operatorName}, {operatorAddress}, email {operatorEmail}, phone {operatorPhone}) of your decision to withdraw from this contract by an unequivocal statement (for example an email). You may use the model withdrawal form below, but it is not obligatory.",
        "You can also exercise your right of withdrawal online through “Vertrag widerrufen” (withdraw from the contract), linked at the bottom of every page of DevStash. If you use this online function, we will send you an acknowledgement of receipt on a durable medium (for example by email) without delay, with the content of the withdrawal statement and the date and time of its receipt.",
        "To meet the withdrawal deadline, it is sufficient for you to send your communication concerning your exercise of the right of withdrawal before the withdrawal period has expired.",
      ],
    },
    {
      id: "consequences",
      heading: "Effects of withdrawal",
      blocks: [
        "If you withdraw from this contract, we shall reimburse to you all payments received from you without undue delay and in any event not later than fourteen days from the day on which we are informed about your decision to withdraw. We will carry out the reimbursement using the same means of payment as you used for the initial transaction, unless you have expressly agreed otherwise; in any event, you will not incur any fees as a result of the reimbursement.",
        "If you asked us to begin the service during the withdrawal period, you shall pay us an amount which is in proportion to what has been provided until you informed us of your withdrawal from this contract, in comparison with the full coverage of the contract.",
      ],
    },
    {
      id: "form",
      heading: "Model withdrawal form",
      blocks: [
        "If you wish to withdraw from the contract, please complete and return this form.",
        {
          items: [
            "To {operatorName}, {operatorAddress}, email {operatorEmail}:",
            "I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract for the provision of the following service: DevStash Pro",
            "Ordered on (*)",
            "Name of consumer(s)",
            "Address of consumer(s)",
            "Signature of consumer(s) (only if this form is notified on paper)",
            "Date",
          ],
        },
        "(*) Delete as appropriate.",
      ],
    },
  ],
};
