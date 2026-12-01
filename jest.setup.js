// Jest setup for React Native native-module mocks

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-vision-camera', () => ({
  Camera: () => null,
  useCameraDevice: () => null,
  useCameraPermission: () => ({ hasPermission: false, canRequestPermission: false, requestPermission: jest.fn() }),
  useCodeScanner: () => ({}),
}));

jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn(async () => ({ didCancel: true })),
}));

jest.mock('react-native-html-to-pdf', () => ({
  generatePDF: jest.fn(async () => ({ filePath: '/tmp/bill.pdf' })),
}));

jest.mock('react-native-share', () => ({
  open: jest.fn(async () => ({ success: true })),
}));

jest.mock('react-native-vision-camera-barcode-scanner', () => ({
  CodeScanner: () => null,
}));

jest.mock('./src/services/firebase/firestoreService', () => ({
  getProducts: jest.fn(async () => []),
  addProduct: jest.fn(async () => 'mock-product-id'),
  updateProduct: jest.fn(async () => {}),
  updateStock: jest.fn(async () => {}),
  deleteProduct: jest.fn(async () => {}),
  getCustomers: jest.fn(async () => []),
  getCustomer: jest.fn(async () => null),
  addCustomer: jest.fn(async () => 'mock-customer-id'),
  updateCustomer: jest.fn(async () => {}),
  updateCustomerBalance: jest.fn(async () => {}),
  getTransactions: jest.fn(async () => []),
  getCustomerTransactions: jest.fn(async () => []),
  addTransaction: jest.fn(async () => 'mock-transaction-id'),
}));

