import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HelpTip } from './HelpTip';

describe('HelpTip', () => {
  it('esconde a explicação até alguém tocar no "?"', () => {
    render(<HelpTip>Avisa 5 minutos depois do horário.</HelpTip>);
    expect(screen.queryByText('Avisa 5 minutos depois do horário.')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Como funciona' }));
    expect(screen.getByText('Avisa 5 minutos depois do horário.')).toBeInTheDocument();
  });
});
