export function AddLabel({children,labelClassName}){
  return <><svg className="add-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 3v10M3 8h10"/></svg><span className={labelClassName}>{children}</span></>;
}
