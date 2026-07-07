/**
 * Component tests for shadcn/ui primitives.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

// ── Button ────────────────────────────────────────────────────────────────────
describe('Button component', () => {
  let Button;
  beforeAll(() => {
    Button = require('@/components/ui/button').Button;
  });

  it('renders with text', () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument();
  });

  it('calls onClick when clicked', () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Submit</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled prop is set', () => {
    render(<Button disabled>Disabled</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('does not call onClick when disabled', () => {
    const onClick = jest.fn();
    render(<Button disabled onClick={onClick}>Disabled</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders destructive variant', () => {
    render(<Button variant="destructive">Delete</Button>);
    expect(screen.getByRole('button', { name: /delete/i })).toBeInTheDocument();
  });

  it('renders outline variant', () => {
    render(<Button variant="outline">Outline</Button>);
    expect(screen.getByRole('button', { name: /outline/i })).toBeInTheDocument();
  });

  it('renders ghost variant', () => {
    render(<Button variant="ghost">Ghost</Button>);
    expect(screen.getByRole('button')).toBeInTheDocument();
  });
});

// ── Input ─────────────────────────────────────────────────────────────────────
describe('Input component', () => {
  let Input;
  beforeAll(() => {
    Input = require('@/components/ui/input').Input;
  });

  it('renders with placeholder', () => {
    render(<Input placeholder="Type here" />);
    expect(screen.getByPlaceholderText('Type here')).toBeInTheDocument();
  });

  it('accepts typed input', () => {
    render(<Input placeholder="Type here" defaultValue="" />);
    const input = screen.getByPlaceholderText('Type here');
    fireEvent.change(input, { target: { value: 'hello world' } });
    expect(input.value).toBe('hello world');
  });

  it('is disabled when disabled prop is set', () => {
    render(<Input disabled placeholder="disabled" />);
    expect(screen.getByPlaceholderText('disabled')).toBeDisabled();
  });

  it('fires onChange handler', () => {
    const onChange = jest.fn();
    render(<Input onChange={onChange} placeholder="test" />);
    fireEvent.change(screen.getByPlaceholderText('test'), { target: { value: 'x' } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

// ── Badge ─────────────────────────────────────────────────────────────────────
describe('Badge component', () => {
  let Badge;
  beforeAll(() => {
    Badge = require('@/components/ui/badge').Badge;
  });

  it('renders text content', () => {
    render(<Badge>Processing</Badge>);
    expect(screen.getByText('Processing')).toBeInTheDocument();
  });

  it('renders with outline variant', () => {
    render(<Badge variant="outline">8/10</Badge>);
    expect(screen.getByText('8/10')).toBeInTheDocument();
  });

  it('renders multiple badges independently', () => {
    render(
      <>
        <Badge>One</Badge>
        <Badge>Two</Badge>
      </>
    );
    expect(screen.getByText('One')).toBeInTheDocument();
    expect(screen.getByText('Two')).toBeInTheDocument();
  });
});

// ── Card ──────────────────────────────────────────────────────────────────────
describe('Card component', () => {
  let Card, CardContent, CardHeader, CardTitle;
  beforeAll(() => {
    const mod = require('@/components/ui/card');
    Card = mod.Card;
    CardContent = mod.CardContent;
    CardHeader = mod.CardHeader;
    CardTitle = mod.CardTitle;
  });

  it('renders card with header and content', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>My Card</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Card body</p>
        </CardContent>
      </Card>
    );
    expect(screen.getByText('My Card')).toBeInTheDocument();
    expect(screen.getByText('Card body')).toBeInTheDocument();
  });

  it('renders nested content', () => {
    render(
      <Card>
        <CardContent>
          <span data-testid="inner">inner</span>
        </CardContent>
      </Card>
    );
    expect(screen.getByTestId('inner')).toBeInTheDocument();
  });
});
