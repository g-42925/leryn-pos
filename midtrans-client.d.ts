declare module 'midtrans-client' {
  interface SnapConfig {
    isProduction: boolean
    serverKey: string
    clientKey?: string
  }
  interface TransactionResult {
    token: string
    redirect_url: string
  }
  class Snap {
    constructor(config: SnapConfig)
    createTransaction(parameter: any): Promise<TransactionResult>
  }
  class CoreApi {
    constructor(config: SnapConfig)
    charge(parameter: any): Promise<any>
  }
}
