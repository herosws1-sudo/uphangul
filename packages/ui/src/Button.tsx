import type { ButtonHTMLAttributes, ComponentPropsWithRef, ReactNode } from 'react';

export type ButtonVariant = 'default' | 'primary' | 'ghost';

export interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'type'> {
  readonly variant?: ButtonVariant;
  /** Submit buttons must opt in explicitly; the default is a plain button. */
  readonly type?: 'button' | 'submit';
  readonly children: ReactNode;
}

const variantClass: Readonly<Record<ButtonVariant, string>> = {
  default: 'kw-btn',
  primary: 'kw-btn kw-btn--primary',
  ghost: 'kw-btn kw-btn--ghost',
};

export function Button({ variant = 'default', type = 'button', className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={className ? `${variantClass[variant]} ${className}` : variantClass[variant]}
    >
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'type' | 'aria-label'
> {
  /** Required: icon-only buttons have no visible text (DESIGN_SYSTEM §6). */
  readonly label: string;
  /** Toggle buttons expose their state through aria-pressed. */
  readonly pressed?: boolean;
  readonly icon: ReactNode;
}

export function IconButton({ label, pressed, icon, className, title, ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      aria-label={label}
      title={title ?? label}
      {...(pressed === undefined ? {} : { 'aria-pressed': pressed })}
      className={className ? `kw-btn kw-btn--icon ${className}` : 'kw-btn kw-btn--icon'}
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}
