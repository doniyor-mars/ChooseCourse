import { env } from 'node:process'
import { createOtpHandler } from '../server/otp.js'

export default createOtpHandler(env)
