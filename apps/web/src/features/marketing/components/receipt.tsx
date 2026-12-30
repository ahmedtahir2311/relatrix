import { RECEIPT } from "../lib/receipt";
import { money } from "../lib/shop";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const { customer, dates, lines, subtotal, tax, shipping, total, method } = RECEIPT;
const STEPS = [
  { title: "Lines add up", text: "Each line is its quantity times the price of a real product. Together they are the subtotal, to the cent." },
  { title: "Totals agree", text: "Tax and shipping go on top, and the payment is for the same amount as the order." },
  { title: "Time runs forward", text: `${customer} signed up before ordering, and nothing arrived before it was shipped.` },
];

/** One generated order, printed like a receipt: five tables whose numbers agree. */
export function Receipt(): React.ReactElement {
  return (
    <Pin screens={2.5} className="mk-scene is-flipped">
      <div role="img" aria-label={`Order ${RECEIPT.id} of ${customer}: ${lines.map(([name, , , sum]) => `${name} ${money(sum)}`).join(", ")}. With tax and shipping it is ${money(total)}, and the payment is ${money(total)} too.`} className="mk-pic mk-receipt-pic">
        <div className="mk-receipt">
          <p className="mk-receipt-title"><span>Order {RECEIPT.id}</span><span>{customer}</span></p>
          <ul>
            {lines.map(([name, quantity, price, sum], i) => (
              <li key={name} className="mk-in" style={during(i * 0.08 - 0.06, 0.06)}><span>{name}<small>{quantity} × {money(price)}</small></span><b>{money(sum)}</b></li>
            ))}
            <li className="mk-in is-sum" style={during(0.25, 0.06)}><span>Subtotal</span><b>{money(subtotal)}</b></li>
            <li className="mk-in" style={during(0.36, 0.05)}><span>Tax</span><b>{money(tax)}</b></li>
            <li className="mk-in" style={during(0.41, 0.05)}><span>Shipping</span><b>{money(shipping)}</b></li>
            <li className="mk-in is-total" style={during(0.47, 0.06)}><span>Total</span><b>{money(total)}</b></li>
            <li className="mk-in" style={during(0.55, 0.06)}><span>Paid by {method}</span><b>{money(total)}</b></li>
          </ul>
        </div>
        <ol className="mk-receipt-dates">
          {dates.map(([what, when], i) => <li key={what} className="mk-in" style={during(0.69 + i * 0.06, 0.06)}><span>{what}</span><b>{when}</b></li>)}
        </ol>
      </div>
      <SceneWords heading="One order out of 48" steps={STEPS} />
    </Pin>
  );
}
