import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BookingStatusBadge, FlagBadge, PaymentStatusBadge, ReportStatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('renders a readable booking label', () => {
    render(<BookingStatusBadge status="pending_review" />);
    expect(screen.getByText('Pending review')).toBeInTheDocument();
  });

  it('renders report publication states', () => {
    render(<ReportStatusBadge status="published" />);
    expect(screen.getByText('Published')).toBeInTheDocument();
  });

  it('renders payment verification states', () => {
    render(
      <div>
        <PaymentStatusBadge status="pending_verification" />
        <PaymentStatusBadge status="refund_pending" />
      </div>,
    );
    expect(screen.getByText('Awaiting verification')).toBeInTheDocument();
    expect(screen.getByText('Refund pending')).toBeInTheDocument();
  });

  it('renders result flags with accessible text', () => {
    render(
      <div>
        <FlagBadge flag="high" />
        <FlagBadge flag="low" />
        <FlagBadge flag="normal" />
      </div>,
    );
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('Low')).toBeInTheDocument();
    expect(screen.getByText('Normal')).toBeInTheDocument();
  });
});
