/*
 * [INPUT]: Shared input-otp implementation and local fixture state.
 * [OUTPUT]: One component family per example; actual source is shown in docs.
 * [POS]: Design preview without business services.
 * [PROTOCOL]: Update examples/.folder.md on changes.
 */
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  InputOTPSeparator,
} from '@boai/ui/input-otp'
export default function Example() {
  return (
    <div className="example-stack">
      <label>
        验证码
        <InputOTP maxLength={6} aria-label="验证码">
          <InputOTPGroup>
            {[0, 1, 2].map((index) => (
              <InputOTPSlot index={index} key={index} />
            ))}
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            {[3, 4, 5].map((index) => (
              <InputOTPSlot index={index} key={index} />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </label>
    </div>
  )
}
