import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export default function Field({ label, type = 'text', error, hint, children, ...props }) {
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label className="field-label" htmlFor={props.id}>{label}</label>
      <div className="field-box">
        <input name={props.name || props.id} type={isPassword && show ? 'text' : type} aria-invalid={!!error} {...props} />
        {isPassword && <button type="button" className="field-toggle" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
      </div>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

export function SubmitButton({ loading, children }) {
  return <button type="submit" className="primary-button auth-submit" disabled={loading} aria-busy={loading}>
    {loading ? <><span className="spinner" /> Please wait</> : children}</button>
}

export const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
export const wait = ms => new Promise(r => setTimeout(r, ms))
