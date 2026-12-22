import { Rich } from './Rich';

export function Steps({ steps }: { steps: string[] }) {
  return (
    <section aria-labelledby="steps-title">
      <h2 id="steps-title">מה עושים עכשיו</h2>
      <ol className="steps">
        {steps.map((step, i) => (
          <li key={i}>
            <label>
              <input type="checkbox" />
              <span>
                <Rich text={step} />
              </span>
            </label>
          </li>
        ))}
      </ol>
    </section>
  );
}
