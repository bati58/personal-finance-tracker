import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import AuthForm from '../AuthForm';

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

test('the preview routes registration to the personal app even with a registration hash', () => {
  vi.stubEnv('VITE_LOCAL_DEMO', 'true');
  window.location.hash = '#register';
  render(<AuthForm onAuthSuccess={() => {}} />);
  expect(
    screen.getByRole('link', { name: 'Create an account in the personal tracker' })
  ).toHaveAttribute('href', 'http://localhost:5173/#register');
  expect(screen.queryByLabelText('Full name')).toBeNull();
});

test('the personal tracker opens registration from the preview link', () => {
  window.location.hash = '#register';
  render(<AuthForm onAuthSuccess={() => {}} />);
  expect(screen.getByLabelText('Full name')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
  expect(window.location.hash).toBe('');
});

test('renders login form', () => {
  render(<AuthForm onAuthSuccess={() => {}} />);
  expect(screen.getByText(/sign in/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  const password = screen.getByLabelText(/^password$/i);
  expect(password).toHaveAttribute('type', 'password');
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
});

test('register form explains validation errors before making a request', () => {
  render(<AuthForm onAuthSuccess={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText('Enter a valid email address.')).toBeVisible();
  expect(screen.getByText('Enter at least 8 characters.')).toBeVisible();
  expect(screen.getByLabelText('Full name')).toHaveAttribute('aria-invalid', 'true');
});

test('the UTF-8 byte limit applies to new passwords and preserves existing logins', () => {
  render(<AuthForm onAuthSuccess={() => {}} />);
  const enterPassword = () =>
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'ሰ'.repeat(25) } });
  enterPassword();
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(screen.queryByText(/72 UTF-8 bytes/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
  enterPassword();
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.getByText(/72 UTF-8 bytes/)).toBeVisible();
});
