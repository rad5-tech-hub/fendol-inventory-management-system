import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { createStore } from 'redux'
import AddSales from './add-sales'

const mockApiGet = vi.fn()
const mockApiPost = vi.fn()
const mockApiV2Get = vi.fn()

vi.mock('../../shared/api/apiLink', () => ({
  default: {
    get: (...args) => mockApiGet(...args),
    post: (...args) => mockApiPost(...args),
  },
  ApiV2: {
    get: (...args) => mockApiV2Get(...args),
  },
}))

vi.mock('../../shared/sidebar/sidebar', () => ({
  default: () => <div data-testid="sidebar" />,
}))

vi.mock('../../shared/header/header', () => ({
  default: () => <div data-testid="header" />,
}))

vi.mock('../../shared/hooks/useIsHatcheryContext', () => ({
  default: () => false,
}))

vi.mock('../../shared/confirm-modal', () => ({
  useConfirm: () => [() => null, vi.fn().mockResolvedValue(true)],
}))

vi.mock('./receipt', () => ({
  default: () => null,
}))

const mockProductTypes = [
  { id: 'pt-dry-fish', name: 'dry-fish' },
  { id: 'pt-feed', name: 'feed' },
  { id: 'pt-feed-bag', name: 'feed-bag' },
  { id: 'pt-fresh-fish', name: 'fresh-fish' },
  { id: 'pt-water', name: 'water' },
]

const mockCustomers = [
  { id: 'cust-1', fullName: 'Jane Doe', category: 'Customer', balance: 0 },
]

function renderAddSales() {
  const store = createStore(() => ({
    activeSite: { id: 'site-1', name: 'Main Site' },
    user: { userTypes: ['super_admin'], siteId: 'site-1' },
  }))
  return render(
    <Provider store={store}>
      <AddSales />
    </Provider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()

  mockApiGet.mockImplementation((url) => {
    if (url === '/fish-stages') return Promise.resolve({ data: { data: [] } })
    if (url === '/customers') return Promise.resolve({ data: { data: mockCustomers } })
    if (url.startsWith('/sales-receipts/')) return Promise.resolve({ status: 200, data: { data: {} } })
    return Promise.resolve({ data: { data: [] } })
  })

  mockApiV2Get.mockImplementation((url) => {
    if (url === '/api/v1/product-types') {
      return Promise.resolve({ data: { data: mockProductTypes } })
    }
    if (url === '/api/v1/products?productType=pt-feed-bag') {
      return Promise.resolve({
        data: {
          data: [
            { id: 'prod-bag-1', productName: 'Empty Feed Bag', productWeight: 1, unit: 'pcs', basePrice: 500 },
          ],
        },
      })
    }
    if (url === '/api/v1/products?productType=pt-water') {
      return Promise.resolve({
        data: {
          data: [
            { id: 'prod-water-1', productName: 'Borehole Water', productWeight: 1, unit: 'tank', basePrice: 2000 },
          ],
        },
      })
    }
    return Promise.resolve({ data: { data: [] } })
  })

  mockApiPost.mockResolvedValue({
    status: 201,
    data: { data: { transactionId: 'tx-123' } },
  })
})

it('sends the picked Feed Bag sales type ID instead of Feed ID when creating a sale', async () => {
  renderAddSales()

  const triggers = await screen.findAllByRole('button', { name: /select sales type/i })
  fireEvent.click(triggers[0])
  fireEvent.click(await screen.findByRole('option', { name: 'Feed Bag' }))

  await waitFor(() => {
    expect(mockApiV2Get).toHaveBeenCalledWith('/api/v1/products?productType=pt-feed-bag')
  })

  const bagCheckbox = await screen.findByRole('checkbox')
  fireEvent.click(bagCheckbox)

  const qtyInput = screen.getByPlaceholderText('Enter no. of bags')
  fireEvent.change(qtyInput, { target: { value: '3' } })

  fireEvent.click(screen.getByRole('button', { name: 'Next' }))

  const customerInput = await screen.findByPlaceholderText('Search Name...')
  fireEvent.change(customerInput, { target: { value: 'Jane' } })
  fireEvent.click(await screen.findByText('Jane Doe (Customer)'))

  fireEvent.change(screen.getByPlaceholderText('Enter description'), {
    target: { value: 'Feed bag sale' },
  })

  fireEvent.click(screen.getByRole('button', { name: /select payment type/i }))
  fireEvent.click(screen.getByRole('option', { name: 'Cash' }))

  fireEvent.change(screen.getByPlaceholderText('Enter amount paid'), {
    target: { value: '1500' },
  })

  fireEvent.click(screen.getByRole('button', { name: 'Add Sale' }))

  await waitFor(() => {
    expect(mockApiPost).toHaveBeenCalledWith(
      '/sales',
      expect.objectContaining({
        salesCategoryId: 'pt-feed-bag',
      })
    )
  })
})

it('sends the picked Water sales type ID instead of Feed ID when creating a sale', async () => {
  renderAddSales()

  const triggers = await screen.findAllByRole('button', { name: /select sales type/i })
  fireEvent.click(triggers[0])
  fireEvent.click(await screen.findByRole('option', { name: 'Water' }))

  await waitFor(() => {
    expect(mockApiV2Get).toHaveBeenCalledWith('/api/v1/products?productType=pt-water')
  })

  const waterCheckbox = await screen.findByRole('checkbox')
  fireEvent.click(waterCheckbox)

  const qtyInput = screen.getByPlaceholderText('Enter no. of bags')
  fireEvent.change(qtyInput, { target: { value: '2' } })

  fireEvent.click(screen.getByRole('button', { name: 'Next' }))

  const customerInput = await screen.findByPlaceholderText('Search Name...')
  fireEvent.change(customerInput, { target: { value: 'Jane' } })
  fireEvent.click(await screen.findByText('Jane Doe (Customer)'))

  fireEvent.change(screen.getByPlaceholderText('Enter description'), {
    target: { value: 'Water sale' },
  })

  fireEvent.click(screen.getByRole('button', { name: /select payment type/i }))
  fireEvent.click(screen.getByRole('option', { name: 'Cash' }))

  fireEvent.change(screen.getByPlaceholderText('Enter amount paid'), {
    target: { value: '4000' },
  })

  fireEvent.click(screen.getByRole('button', { name: 'Add Sale' }))

  await waitFor(() => {
    expect(mockApiPost).toHaveBeenCalledWith(
      '/sales',
      expect.objectContaining({
        salesCategoryId: 'pt-water',
      })
    )
  })
})

it('allows entering decimal amounts in Amount Paid and submits numeric value', async () => {
  renderAddSales()

  const triggers = await screen.findAllByRole('button', { name: /select sales type/i })
  fireEvent.click(triggers[0])
  fireEvent.click(await screen.findByRole('option', { name: 'Feed Bag' }))

  await waitFor(() => {
    expect(mockApiV2Get).toHaveBeenCalledWith('/api/v1/products?productType=pt-feed-bag')
  })

  fireEvent.click(await screen.findByRole('checkbox'))
  fireEvent.change(screen.getByPlaceholderText('Enter no. of bags'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: 'Next' }))

  const customerInput = await screen.findByPlaceholderText('Search Name...')
  fireEvent.change(customerInput, { target: { value: 'Jane' } })
  fireEvent.click(await screen.findByText('Jane Doe (Customer)'))

  fireEvent.change(screen.getByPlaceholderText('Enter description'), {
    target: { value: 'Decimal amount sale' },
  })

  fireEvent.click(screen.getByRole('button', { name: /select payment type/i }))
  fireEvent.click(screen.getByRole('option', { name: 'Cash' }))

  const amountInput = screen.getByPlaceholderText('Enter amount paid')

  // Typing integer part
  fireEvent.change(amountInput, { target: { value: '1500' } })
  expect(amountInput.value).toBe('1,500')

  // Typing trailing decimal point should be preserved
  fireEvent.change(amountInput, { target: { value: '1,500.' } })
  expect(amountInput.value).toBe('1,500.')

  // Typing trailing zero after decimal point should be preserved
  fireEvent.change(amountInput, { target: { value: '1,500.0' } })
  expect(amountInput.value).toBe('1,500.0')

  // Completing decimal amount
  fireEvent.change(amountInput, { target: { value: '1,500.05' } })
  expect(amountInput.value).toBe('1,500.05')

  // Rejects second decimal point or invalid characters
  fireEvent.change(amountInput, { target: { value: '1,500.05.' } })
  expect(amountInput.value).toBe('1,500.05')

  fireEvent.click(screen.getByRole('button', { name: 'Add Sale' }))

  await waitFor(() => {
    expect(mockApiPost).toHaveBeenCalledWith(
      '/sales',
      expect.objectContaining({
        amountPaid: 1500.05,
      })
    )
  })
})
