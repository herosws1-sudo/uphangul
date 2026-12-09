// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, IconButton } from './Button';

afterEach(cleanup);

describe('Button', () => {
  it('renders a non-submit button by default and handles clicks', () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>확인</Button>);
    const button = screen.getByRole('button', { name: '확인' });
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('applies the variant class and does not fire when disabled', () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" disabled onClick={onClick}>
        저장
      </Button>,
    );
    const button = screen.getByRole('button', { name: '저장' });
    expect(button.className).toContain('kw-btn--primary');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('IconButton', () => {
  it('exposes an accessible name and hides the icon from assistive tech', () => {
    render(<IconButton label="진하게" icon={<svg />} />);
    const button = screen.getByRole('button', { name: '진하게' });
    expect(button.getAttribute('title')).toBe('진하게');
    expect(button.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(button.hasAttribute('aria-pressed')).toBe(false);
  });

  it('reflects toggle state with aria-pressed', () => {
    render(<IconButton label="기울임" pressed icon={<svg />} />);
    expect(screen.getByRole('button', { name: '기울임' }).getAttribute('aria-pressed')).toBe('true');
  });
});
