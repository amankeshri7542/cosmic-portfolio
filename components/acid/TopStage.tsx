import { LiquidField } from "./LiquidField";

/** The marbled field behind the top of an inner page. It fades into the page ground below the page head. */
export function TopStage() {
  return (
    <div className="stage top-stage" aria-hidden="true">
      <LiquidField />
    </div>
  );
}
