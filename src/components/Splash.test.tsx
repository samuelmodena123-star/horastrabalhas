import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Splash } from './Splash';

afterEach(cleanup);

describe('Splash', () => {
  it('mostra o nome do app e avisa o leitor de tela do que está carregando', () => {
    render(<Splash label="Carregando configurações" />);
    expect(screen.getByText('Ponto Fiscal')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando configurações...');
  });
});
